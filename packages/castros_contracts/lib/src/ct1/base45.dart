import 'dart:typed_data';

/// Base45 (RFC 9285): only characters of the QR alphanumeric mode.
abstract final class Base45 {
  static const String alphabet = r'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

  static String encode(List<int> bytes) {
    final out = StringBuffer();
    for (var i = 0; i + 1 < bytes.length; i += 2) {
      var n = bytes[i] * 256 + bytes[i + 1];
      for (var k = 0; k < 3; k++) {
        out.write(alphabet[n % 45]);
        n ~/= 45;
      }
    }
    if (bytes.length.isOdd) {
      final n = bytes.last;
      out
        ..write(alphabet[n % 45])
        ..write(alphabet[n ~/ 45]);
    }
    return out.toString();
  }

  /// Throws [FormatException] on characters outside the alphabet or invalid groups.
  static Uint8List decode(String text) {
    if (text.length % 3 == 1) throw FormatException('Dangling Base45 character', text);
    final out = BytesBuilder(copy: false);
    int value(int i) {
      final v = alphabet.indexOf(text[i]);
      if (v < 0) throw FormatException('Invalid Base45 character', text, i);
      return v;
    }

    for (var i = 0; i < text.length; i += 3) {
      if (i + 2 < text.length) {
        final n = value(i) + value(i + 1) * 45 + value(i + 2) * 2025;
        if (n > 0xFFFF) throw FormatException('Invalid Base45 triplet', text, i);
        out
          ..addByte(n >> 8)
          ..addByte(n & 0xFF);
      } else {
        final n = value(i) + value(i + 1) * 45;
        if (n > 0xFF) throw FormatException('Invalid Base45 pair', text, i);
        out.addByte(n);
      }
    }
    return out.takeBytes();
  }
}
