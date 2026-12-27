import 'dart:async';
import 'dart:convert';
import 'dart:io' show File;
import 'dart:math';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import '../config.dart';

enum DriveFailure {
  /// Worth trying again: no connection, too many requests or an error of the server.
  transient,

  /// The token is not accepted: expired, or the owner took the permission back.
  unauthorized,

  /// The owner's Drive is full.
  quota,

  /// The Drive API is not enabled in the Google Cloud project.
  disabled,

  /// Google will not accept it, however many times it is sent.
  rejected,
}

final class DriveException implements Exception {
  const DriveException(this.failure, [this.code]);

  final DriveFailure failure;

  /// HTTP status, for the logs. Never the text of the answer: it can have the name of the file.
  final int? code;

  @override
  String toString() => 'DriveException(${failure.name}, $code)';
}

typedef DriveFile = ({String id, String link});

enum DriveItemState { usable, trashed, missing }

/// The calls of Drive API v3 that the apps need, with the scope `drive.file`: they only see what they
/// created themselves (RF-HUB-11).
class DriveClient {
  DriveClient(this._token, [http.Client? client]) : _http = client ?? http.Client();

  static const folderType = 'application/vnd.google-apps.folder';

  /// Google asks for [uploadInPieces] above this.
  static const maxBytes = 5 * 1024 * 1024;

  /// Google only takes multiples of 256 KB. What is lost with the connection is one piece at most.
  static const _pieceBytes = 4 * 1024 * 1024;

  static const _timeout = Duration(seconds: 60);
  static const _pieceTimeout = Duration(minutes: 3);
  static const _fields = 'id,webViewLink';

  final String _token;
  final http.Client _http;

  void close() => _http.close();

  /// Chosen before anything is created, so that a repeated call never creates a second one.
  Future<String> newId() async {
    final json = await _send('GET', '/drive/v3/files/generateIds', query: {'count': '1', 'space': 'drive'});
    return (json['ids'] as List<Object?>).first! as String;
  }

  /// Something inside a folder of the trash is in the trash too.
  Future<DriveItemState> stateOf(String id) async {
    try {
      final json = await _send('GET', '/drive/v3/files/$id', query: {'fields': 'trashed'});
      return json['trashed'] == true ? DriveItemState.trashed : DriveItemState.usable;
    } on DriveException catch (error) {
      if (error.code == 404) return DriveItemState.missing;
      rethrow;
    }
  }

  Future<DriveFile> get(String id) async =>
      _file(await _send('GET', '/drive/v3/files/$id', query: {'fields': _fields}));

  /// False when the [id] was already used.
  Future<bool> createFolder(String id, String name, {String? parent}) async {
    final metadata = {
      'id': id,
      'name': name,
      'mimeType': folderType,
      if (parent != null) 'parents': [parent],
    };
    try {
      await _send('POST', '/drive/v3/files', query: {'fields': 'id'}, body: utf8.encode(jsonEncode(metadata)));
      return true;
    } on DriveException catch (error) {
      if (error.code == 409) return false;
      rethrow;
    }
  }

  /// The same content, already in [folder] (RF-HUB-14).
  Future<DriveFile?> findCopy(String folder, String sha256) async {
    final json = await _send(
      'GET',
      '/drive/v3/files',
      query: {
        'q': "'$folder' in parents and trashed = false and appProperties has { key='sha256' and value='$sha256' }",
        'fields': 'files($_fields)',
        'pageSize': '1',
      },
    );
    final files = json['files'] as List<Object?>? ?? const [];
    return files.isEmpty ? null : _file(files.first! as Map<String, Object?>);
  }

  Future<DriveFile> upload({
    required String id,
    required String folder,
    required String name,
    required String mimeType,
    required String sha256,
    required Uint8List bytes,
  }) async {
    final metadata = jsonEncode({
      'id': id,
      'name': name,
      'parents': [folder],
      'appProperties': {'sha256': sha256},
    });
    // The content is binary and may have any text in it; this one is not in a hash.
    final boundary = 'castros-$sha256-$id';
    final body = BytesBuilder(copy: false)
      ..add(utf8.encode('--$boundary\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n$metadata\r\n'))
      ..add(utf8.encode('--$boundary\r\nContent-Type: $mimeType\r\n\r\n'))
      ..add(bytes)
      ..add(utf8.encode('\r\n--$boundary--'));
    try {
      final json = await _send(
        'POST',
        '/upload/drive/v3/files',
        query: {'uploadType': 'multipart', 'fields': _fields},
        body: body.takeBytes(),
        contentType: 'multipart/related; boundary=$boundary',
      );
      return _file(json);
    } on DriveException catch (error) {
      // Sent before, and the answer was lost.
      if (error.code == 409) return get(id);
      rethrow;
    }
  }

  /// Sends [file] in pieces (RF-HUB-40). [session] is where an earlier attempt stopped: it goes on from the
  /// last piece that Google has. [onSession] is told of a new one, or null when it ended. [onSent] is told how
  /// much Google has, and stops everything with false: then the answer is null.
  /// https://developers.google.com/workspace/drive/api/guides/manage-uploads#resumable
  Future<DriveFile?> uploadInPieces({
    required String id,
    required String folder,
    required String name,
    required String mimeType,
    required String sha256,
    required File file,
    required int sizeBytes,
    required String? session,
    required Future<void> Function(String? session) onSession,
    required Future<bool> Function(int sentBytes) onSent,
  }) async {
    var place = session;
    var sent = 0;
    if (place != null) {
      try {
        final answer = await _piece(place, 'bytes */$sizeBytes');
        if (answer.file case final done?) return done;
        sent = answer.sent;
      } on DriveException catch (error) {
        if (!_isOver(error)) rethrow;
        place = null;
      }
    }
    if (place == null) {
      try {
        final response = await _request(
          'POST',
          '/upload/drive/v3/files',
          query: {'uploadType': 'resumable', 'fields': _fields},
          headers: {'X-Upload-Content-Type': mimeType, 'X-Upload-Content-Length': '$sizeBytes'},
          body: utf8.encode(
            jsonEncode({
              'id': id,
              'name': name,
              'parents': [folder],
              'appProperties': {'sha256': sha256},
            }),
          ),
        );
        place = response.headers['location'];
      } on DriveException catch (error) {
        // Sent before, and the last answer was lost.
        if (error.code == 409) return get(id);
        rethrow;
      }
      if (place == null) throw const DriveException(DriveFailure.transient);
      await onSession(place);
    }
    final source = await file.open();
    try {
      while (true) {
        if (!await onSent(sent)) return null;
        await source.setPosition(sent);
        final bytes = await source.read(min(_pieceBytes, sizeBytes - sent));
        final answer = await _piece(place, 'bytes $sent-${sent + bytes.length - 1}/$sizeBytes', bytes);
        if (answer.file case final done?) return done;
        if (answer.sent <= sent) throw const DriveException(DriveFailure.transient);
        sent = answer.sent;
      }
    } on DriveException catch (error) {
      if (!_isOver(error)) rethrow;
      await onSession(null);
      throw const DriveException(DriveFailure.transient);
    } finally {
      await source.close();
    }
  }

  /// The session does not exist any more: from the start.
  static bool _isOver(DriveException error) => error.code == 404 || error.code == 410;

  /// One piece, or a question about what Google has ([bytes] empty).
  Future<({DriveFile? file, int sent})> _piece(String session, String range, [List<int> bytes = const []]) async {
    final response = await _call(
      http.Request('PUT', Uri.parse(session))
        ..headers['Content-Range'] = range
        ..bodyBytes = bytes,
      timeout: _pieceTimeout,
    );
    if (response.statusCode == _goOn) {
      // "bytes=0-4194303", or nothing at all.
      final last = int.tryParse(response.headers['range']?.split('-').last ?? '');
      return (file: null, sent: last == null ? 0 : last + 1);
    }
    return (file: _file(_decode(response.body)), sent: 0);
  }

  /// "Resume incomplete": Google waits for the next piece.
  static const _goOn = 308;

  /// To the trash, where Google deletes it after 30 days. One that is gone already is fine.
  Future<void> trash(String id) async {
    try {
      await _send('PATCH', '/drive/v3/files/$id', query: {'fields': 'id'}, body: utf8.encode('{"trashed":true}'));
    } on DriveException catch (error) {
      if (error.code != 404) rethrow;
    }
  }

  Future<Uint8List> download(String id) async =>
      (await _request('GET', '/drive/v3/files/$id', query: {'alt': 'media'})).bodyBytes;

  static DriveFile _file(Map<String, Object?> json) =>
      (id: json['id']! as String, link: json['webViewLink']! as String);

  Future<Map<String, Object?>> _send(
    String method,
    String path, {
    Map<String, String> query = const {},
    List<int>? body,
    String contentType = 'application/json; charset=UTF-8',
  }) async => _decode((await _request(method, path, query: query, body: body, contentType: contentType)).body);

  Future<http.Response> _request(
    String method,
    String path, {
    Map<String, String> query = const {},
    Map<String, String> headers = const {},
    List<int>? body,
    String contentType = 'application/json; charset=UTF-8',
  }) {
    final uri = AppConfig.useEmulators
        ? Uri.http('${AppConfig.emulatorHost}:$emulatorPort', path, query)
        : Uri.https('www.googleapis.com', path, query);
    final request = http.Request(method, uri)..headers.addAll(headers);
    if (body != null) {
      request
        ..headers['Content-Type'] = contentType
        ..bodyBytes = body;
    }
    return _call(request);
  }

  Future<http.Response> _call(http.Request request, {Duration timeout = _timeout}) async {
    request
      ..headers['Authorization'] = 'Bearer $_token'
      ..followRedirects = false;
    final http.Response response;
    try {
      response = await _http.send(request).then(http.Response.fromStream).timeout(timeout);
    } on Exception {
      throw const DriveException(DriveFailure.transient);
    }
    if (response.statusCode ~/ 100 == 2 || response.statusCode == _goOn) return response;
    throw DriveException(_failure(response.statusCode, _decode(response.body)), response.statusCode);
  }

  static Map<String, Object?> _decode(String body) {
    try {
      return switch (jsonDecode(body)) {
        final Map<String, Object?> json => json,
        _ => const {},
      };
    } on FormatException {
      return const {};
    }
  }

  /// https://developers.google.com/workspace/drive/api/guides/handle-errors
  static DriveFailure _failure(int status, Map<String, Object?> json) {
    if (status == 401) return DriveFailure.unauthorized;
    if (status == 408 || status == 429 || status >= 500) return DriveFailure.transient;
    if (status != 403) return DriveFailure.rejected;
    final reason = switch (json['error']) {
      {'errors': [{'reason': final String reason}, ...]} => reason,
      _ => '',
    };
    return switch (reason) {
      'rateLimitExceeded' || 'userRateLimitExceeded' || 'dailyLimitExceeded' => DriveFailure.transient,
      'storageQuotaExceeded' => DriveFailure.quota,
      'accessNotConfigured' => DriveFailure.disabled,
      'insufficientPermissions' => DriveFailure.unauthorized,
      _ => DriveFailure.rejected,
    };
  }

  /// A pretend Drive on the PC, only for builds that use the emulators.
  static const emulatorPort = 9250;
}
