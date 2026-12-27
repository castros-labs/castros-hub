import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:flutter/services.dart';

import 'drive/drive_client.dart';

const _files = MethodChannel('castros_core/files');

/// A long one gets smaller pages: the whole file has to fit in [DriveClient.maxBytes].
const _maxPageBytes = 800 * 1024;
const _overhead = 64 * 1024;

typedef _Page = ({Uint8List jpeg, int width, int height});

/// Photos of paper in one PDF, a page each: small enough to keep, readable, upright and with nothing
/// about where they were taken (RF-HUB-15). Null when one of them is not an image. The same photos
/// always give the same file, so Google Drive does not keep it twice (RF-HUB-14).
Future<Uint8List?> pdfOfPhotos(List<File> photos) async {
  final pages = await _files.invokeListMethod<Map<Object?, Object?>>('pages', {
    'paths': [for (final photo in photos) photo.path],
    'maxBytes': min(_maxPageBytes, (DriveClient.maxBytes - _overhead) ~/ max(photos.length, 1)),
  });
  return pages == null
      ? null
      : _pdf([
          for (final page in pages)
            (jpeg: page['jpeg']! as Uint8List, width: page['width']! as int, height: page['height']! as int),
        ]);
}

/// The images go in as they are.
Uint8List _pdf(List<_Page> pages) {
  final out = BytesBuilder();
  final offsets = <int>[];
  void text(String value) => out.add(latin1.encode(value));
  void object(void Function() body) {
    offsets.add(out.length);
    text('${offsets.length} 0 obj\n');
    body();
    text('\nendobj\n');
  }

  void stream(String entries, List<int> bytes) {
    text('<<$entries /Length ${bytes.length}>>\nstream\n');
    out.add(bytes);
    text('\nendstream');
  }

  text('%PDF-1.4\n');
  // Object 1 is the catalogue and 2 the list; each page then has 3: itself, its drawing and its image.
  object(() => text('<</Type /Catalog /Pages 2 0 R>>'));
  object(() {
    final kids = [for (var i = 0; i < pages.length; i++) '${3 + i * 3} 0 R'].join(' ');
    text('<</Type /Pages /Kids [$kids] /Count ${pages.length}>>');
  });
  for (final (index, page) in pages.indexed) {
    final first = 3 + index * 3;
    // As wide as an A4 page.
    const width = 595;
    final height = (width * page.height / page.width).round();
    object(
      () => text(
        '<</Type /Page /Parent 2 0 R /MediaBox [0 0 $width $height] '
        '/Resources <</XObject <</I ${first + 2} 0 R>>>> /Contents ${first + 1} 0 R>>',
      ),
    );
    object(() => stream('', latin1.encode('q $width 0 0 $height 0 0 cm /I Do Q')));
    object(
      () => stream(
        '/Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} '
        '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
        page.jpeg,
      ),
    );
  }
  final table = out.length;
  text('xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n');
  for (final offset in offsets) {
    text('${'$offset'.padLeft(10, '0')} 00000 n \n');
  }
  text('trailer\n<</Size ${offsets.length + 1} /Root 1 0 R>>\nstartxref\n$table\n%%EOF\n');
  return out.takeBytes();
}
