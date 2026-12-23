/// Accented lower-case letters of the Latin alphabet by base letter: what Unicode NFD would split.
/// Dart has no NFD of its own, and one more dependency is not worth it for this.
const _accented = {
  'a': 'àáâãäåāăąǎǟǡǻȁȃȧḁạảấầẩẫậắằẳẵặ',
  'b': 'ḃḅḇ',
  'c': 'çćĉċčḉ',
  'd': 'ďḋḍḏḑḓ',
  'e': 'èéêëēĕėęěȅȇȩḕḗḙḛḝẹẻẽếềểễệ',
  'f': 'ḟ',
  'g': 'ĝğġģǧǵḡ',
  'h': 'ĥȟḣḥḧḩḫẖ',
  'i': 'ìíîïĩīĭįǐȉȋḭḯỉị',
  'j': 'ĵǰ',
  'k': 'ķǩḱḳḵ',
  'l': 'ĺļľḷḹḻḽ',
  'm': 'ḿṁṃ',
  'n': 'ñńņňǹṅṇṉṋ',
  'o': 'òóôõöōŏőơǒǫǭȍȏȫȭȯȱṍṏṑṓọỏốồổỗộớờởỡợ',
  'p': 'ṕṗ',
  'r': 'ŕŗřȑȓṙṛṝṟ',
  's': 'śŝşšșṡṣṥṧṩ',
  't': 'ţťțṫṭṯṱẗ',
  'u': 'ùúûüũūŭůűųưǔǖǘǚǜȕȗṳṵṷṹṻụủứừửữự',
  'v': 'ṽṿ',
  'w': 'ŵẁẃẅẇẉẘ',
  'x': 'ẋẍ',
  'y': 'ýÿŷȳẏẙỳỵỷỹ',
  'z': 'źżžẑẓẕ',
};

final _base = {
  for (final MapEntry(key: letter, value: accented) in _accented.entries)
    for (final rune in accented.runes) rune: letter,
};

final _spaces = RegExp(r'\s+');

/// Text to compare names, descriptions and keywords (RF-FIN-11, 22): no accents, lower case, single
/// spaces. `contracts/tools/validate.py` has the same rule.
String normalizeText(String text) {
  final plain = StringBuffer();
  for (final rune in text.toLowerCase().runes) {
    if (rune >= 0x300 && rune <= 0x36F) continue; // An accent typed apart from its letter.
    plain.write(_base[rune] ?? String.fromCharCode(rune));
  }
  return plain.toString().trim().replaceAll(_spaces, ' ');
}
