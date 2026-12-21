/// CRC-32 (IEEE 802.3, the zlib one). Detects corruption, not forgery.
int crc32(List<int> bytes) {
  var crc = 0xFFFFFFFF;
  for (final b in bytes) {
    crc = _table[(crc ^ b) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) & 0xFFFFFFFF;
}

/// Eight uppercase hex digits, as in the CT1 envelope.
String crc32Hex(List<int> bytes) => crc32(bytes).toRadixString(16).toUpperCase().padLeft(8, '0');

final List<int> _table = List<int>.generate(256, (n) {
  var c = n;
  for (var k = 0; k < 8; k++) {
    c = (c & 1) != 0 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
  }
  return c;
}, growable: false);
