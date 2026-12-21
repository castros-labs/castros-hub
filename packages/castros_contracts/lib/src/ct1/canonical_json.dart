import 'dart:convert';

/// Canonical JSON of a value produced by a generated model's `toJson()`.
///
/// Keys keep their insertion order (the generated `toJson()` follows the schema order),
/// no whitespace, UTF-8 characters kept as they are, and numbers with an integral value
/// written without a fraction (`3`, never `3.0`), as in Python and JavaScript.
String canonicalJson(Object? value) => jsonEncode(_normalize(value));

Object? _normalize(Object? v) {
  if (v is double) {
    if (!v.isFinite) throw ArgumentError.value(v, 'value', 'JSON has no NaN or infinity');
    return v == v.truncateToDouble() && v.abs() <= 9007199254740991 ? v.toInt() : v;
  }
  if (v is List) return [for (final e in v) _normalize(e)];
  if (v is Map) return {for (final MapEntry(:key, :value) in v.entries) key: _normalize(value)};
  return v;
}
