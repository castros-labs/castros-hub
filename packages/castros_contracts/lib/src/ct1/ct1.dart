import 'dart:convert';
import 'dart:io' show ZLibDecoder, ZLibEncoder;
import 'dart:math';
import 'dart:typed_data';

import '../generated/qr_payload.g.dart';
import '../runtime/json.dart';
import 'base45.dart';
import 'canonical_json.dart';
import 'crc32.dart';

/// Why a CT1 QR code was rejected. Each kind has its own message in the apps' UI.
enum Ct1ErrorKind {
  /// Not a Castro's Test report ("Não é um relatório Castro's Test").
  notCt1,

  /// Parts of different reports, or a part that changed.
  inconsistentParts,

  /// Not every part has been read yet.
  incomplete,

  /// Base45, CRC-32 or deflate failed ("Leitura corrompida, repetir").
  corrupted,

  /// Inflated payload above the 4096-byte cap (decompression bomb).
  tooLarge,

  /// Not UTF-8 JSON, not valid against qr-payload.schema.json, or bad indexes ("Payload inválido").
  invalidPayload,
}

final class Ct1Exception implements Exception {
  const Ct1Exception(this.kind, this.message);

  final Ct1ErrorKind kind;
  final String message;

  @override
  String toString() => 'Ct1Exception(${kind.name}: $message)';
}

/// One parsed `CT1:<part>/<total>:<sessionId>:<crc32>:<chunk>` envelope.
final class Ct1Part {
  const Ct1Part._(this.raw, this.part, this.total, this.sessionId, this.crc, this.chunk);

  /// Throws [Ct1Exception] ([Ct1ErrorKind.notCt1]) when [raw] is not a CT1 envelope.
  factory Ct1Part.parse(String raw) {
    final m = _envelope.firstMatch(raw);
    if (m == null) throw const Ct1Exception(Ct1ErrorKind.notCt1, 'Not a CT1 envelope');
    final part = int.parse(m.group(1)!);
    final total = int.parse(m.group(2)!);
    if (part > total) throw const Ct1Exception(Ct1ErrorKind.inconsistentParts, 'Part number above the total');
    return Ct1Part._(raw, part, total, m.group(3)!, m.group(4)!, m.group(5)!);
  }

  static final _envelope = RegExp(r'^CT1:([1-4])/([1-4]):([0-9A-Z]{6}):([0-9A-F]{8}):(.+)$');

  final String raw;
  final int part;
  final int total;
  final String sessionId;
  final String crc;
  final String chunk;
}

/// The CT1 QR codec (contracts/README.md): canonical JSON → raw deflate → CRC-32 → Base45 → parts.
abstract final class Ct1 {
  static const int maxChunkChars = 1200;
  static const int maxParts = 4;
  static const int maxInflatedBytes = 4096;

  static final _sessionId = RegExp(r'^[0-9A-Z]{6}$');
  static const _sessionAlphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  /// A random session id `[0-9A-Z]{6}`.
  static String randomSessionId([Random? random]) {
    final r = random ?? Random.secure();
    return String.fromCharCodes(List.generate(6, (_) => _sessionAlphabet.codeUnitAt(r.nextInt(36))));
  }

  /// Canonical JSON of a payload (keys in schema order, no whitespace).
  static String canonical(QrPayload payload) => canonicalJson(payload.toJson());

  /// Encodes [payload] into 1 to 4 envelopes.
  ///
  /// The payload is validated against the schema first, so an invalid report is never emitted.
  static List<String> encode(QrPayload payload, {required String sessionId}) {
    if (!_sessionId.hasMatch(sessionId)) throw ArgumentError.value(sessionId, 'sessionId', 'must be [0-9A-Z]{6}');
    final validated = QrPayload.fromJson(jsonDecode(canonical(payload)));
    final bytes = utf8.encode(canonical(validated));
    if (bytes.length > maxInflatedBytes) {
      // Decoders reject anything above this cap, so it must never be emitted.
      throw ArgumentError('Report JSON is ${bytes.length} bytes; the limit is $maxInflatedBytes');
    }
    final deflated = ZLibEncoder(raw: true, level: 9).convert(bytes);
    final crc = crc32Hex(deflated);
    final text = Base45.encode(deflated);
    final chunks = [
      for (var i = 0; i < text.length; i += maxChunkChars) text.substring(i, min(i + maxChunkChars, text.length)),
    ];
    if (chunks.length > maxParts) {
      throw ArgumentError('Report too large for $maxParts QR codes (${text.length} characters)');
    }
    return [for (var i = 0; i < chunks.length; i++) 'CT1:${i + 1}/${chunks.length}:$sessionId:$crc:${chunks[i]}'];
  }

  /// Decodes a complete set of envelopes, in any order. Rejects at the first failure.
  static QrPayload decode(List<String> envelopes) {
    if (envelopes.isEmpty) throw const Ct1Exception(Ct1ErrorKind.incomplete, 'No parts');
    final parts = envelopes.map(Ct1Part.parse).toList()..sort((a, b) => a.part.compareTo(b.part));
    final first = parts.first;
    for (final p in parts) {
      if (p.total != first.total || p.sessionId != first.sessionId || p.crc != first.crc) {
        throw const Ct1Exception(Ct1ErrorKind.inconsistentParts, 'Parts of different reports');
      }
    }
    if (parts.map((p) => p.part).toSet().length != parts.length) {
      throw const Ct1Exception(Ct1ErrorKind.inconsistentParts, 'Repeated part');
    }
    if (parts.length != first.total) {
      throw Ct1Exception(Ct1ErrorKind.incomplete, '${parts.length}/${first.total} parts');
    }

    final Uint8List data;
    try {
      data = Base45.decode(parts.map((p) => p.chunk).join());
    } on FormatException catch (e) {
      throw Ct1Exception(Ct1ErrorKind.corrupted, e.message);
    }
    if (crc32Hex(data) != first.crc) throw const Ct1Exception(Ct1ErrorKind.corrupted, 'CRC-32 mismatch');

    final bytes = _inflate(data);
    final Object? json;
    try {
      json = jsonDecode(utf8.decode(bytes));
    } on FormatException catch (e) {
      throw Ct1Exception(Ct1ErrorKind.invalidPayload, 'Not UTF-8 JSON: ${e.message}');
    }
    try {
      return QrPayload.fromJson(json);
    } on ContractViolation catch (e) {
      throw Ct1Exception(Ct1ErrorKind.invalidPayload, '${e.path}: ${e.message}');
    }
  }

  static Uint8List _inflate(Uint8List data) {
    final sink = _CappedSink(maxInflatedBytes);
    try {
      ZLibDecoder(raw: true).startChunkedConversion(sink)
        ..add(data)
        ..close();
    } on _TooLarge {
      throw const Ct1Exception(Ct1ErrorKind.tooLarge, 'Inflated payload above $maxInflatedBytes bytes');
    } on Exception catch (e) {
      throw Ct1Exception(Ct1ErrorKind.corrupted, 'Invalid deflate data: $e');
    }
    return sink.bytes.takeBytes();
  }

  /// Step 7: every result and note index exists in the catalog (`< testCount`) and results are unique.
  static void checkIndexes(QrPayload payload, int testCount) {
    final indexes = payload.results.map((r) => r.index).toList();
    final all = [...indexes, ...?payload.notes?.map((n) => n.index)];
    if (all.any((i) => i >= testCount)) {
      throw Ct1Exception(Ct1ErrorKind.invalidPayload, 'Index outside catalog v${payload.catalogVersion}');
    }
    if (indexes.toSet().length != indexes.length) {
      throw const Ct1Exception(Ct1ErrorKind.invalidPayload, 'Repeated result index');
    }
  }

  static final _unsafe = RegExp('[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]');

  /// Step 8: a note as plain text (control and bidi-override characters removed, trimmed).
  /// Render the result as text, never as HTML.
  static String sanitizeNote(String note) => note.replaceAll(_unsafe, '').trim();
}

/// Collects the parts of one multi-part report as they are scanned ("2/3 lidos").
final class Ct1Collector {
  final Map<int, Ct1Part> _parts = {};

  /// Session id of the report being collected, once the first part was read.
  String? get sessionId => _parts.values.firstOrNull?.sessionId;
  int get received => _parts.length;
  int? get total => _parts.values.firstOrNull?.total;
  bool get isComplete => total != null && received == total;

  /// Missing part numbers, e.g. `[2]` for "falta a parte 2".
  List<int> get missing => total == null
      ? const []
      : [
          for (var i = 1; i <= total!; i++)
            if (!_parts.containsKey(i)) i,
        ];

  /// Adds a scanned code. Repeated scans of the same part are ignored.
  ///
  /// Throws [Ct1Exception]: [Ct1ErrorKind.notCt1] for another kind of QR, and
  /// [Ct1ErrorKind.inconsistentParts] for a part of another report (start a new collector).
  void add(String raw) {
    final p = Ct1Part.parse(raw);
    final first = _parts.values.firstOrNull;
    if (first != null && (p.sessionId != first.sessionId || p.total != first.total || p.crc != first.crc)) {
      throw const Ct1Exception(Ct1ErrorKind.inconsistentParts, 'Part of another report');
    }
    final existing = _parts[p.part];
    if (existing != null && existing.raw != p.raw) {
      throw const Ct1Exception(Ct1ErrorKind.inconsistentParts, 'Same part with different content');
    }
    _parts[p.part] = p;
  }

  /// Decodes the report. Throws [Ct1Exception] ([Ct1ErrorKind.incomplete]) until every part was read.
  QrPayload decode() => Ct1.decode([for (final p in _parts.values) p.raw]);
}

final class _TooLarge implements Exception {
  const _TooLarge();
}

final class _CappedSink implements Sink<List<int>> {
  _CappedSink(this.cap);

  final int cap;
  final BytesBuilder bytes = BytesBuilder(copy: false);

  @override
  void add(List<int> chunk) {
    if (bytes.length + chunk.length > cap) throw const _TooLarge();
    bytes.add(chunk);
  }

  @override
  void close() {}
}
