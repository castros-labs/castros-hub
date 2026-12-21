import 'dart:convert';

/// Thrown when a JSON value does not satisfy its contract.
///
/// [path] is a JSON-pointer-like location, e.g. `$/r/3/1`.
final class ContractViolation implements Exception {
  const ContractViolation(this.path, this.message);

  final String path;
  final String message;

  @override
  String toString() => 'ContractViolation($path: $message)';
}

/// Decoding and encoding helpers used by the generated models.
///
/// Not part of the public API of `castros_contracts`.
abstract final class J {
  /// Sentinel for `copyWith` parameters of nullable fields.
  static const Object unset = _Unset();

  static Never fail(String path, String message) => throw ContractViolation(path, message);

  /// A JSON object with only [allowed] keys and every [required] key.
  static Map<String, Object?> object(
    Object? v,
    String path, {
    required Set<String> allowed,
    required List<String> required,
  }) {
    if (v is! Map) fail(path, 'must be an object');
    final out = <String, Object?>{};
    for (final MapEntry(:key, :value) in v.entries) {
      if (key is! String) fail(path, 'keys must be strings');
      if (!allowed.contains(key)) fail('$path/$key', 'is not allowed');
      out[key] = value;
    }
    for (final k in required) {
      if (!out.containsKey(k)) fail('$path/$k', 'is required');
    }
    return out;
  }

  /// A JSON array used as a tuple of [minItems] to [maxItems] items.
  static List<Object?> tuple(Object? v, String path, {required int minItems, required int maxItems}) {
    if (v is! List) fail(path, 'must be an array');
    if (v.length < minItems || v.length > maxItems) {
      fail(path, minItems == maxItems ? 'must have $minItems items' : 'must have $minItems to $maxItems items');
    }
    return v;
  }

  static String string(Object? v, String path, {int? minLength, int? maxLength, RegExp? pattern}) {
    if (v is! String) fail(path, 'must be a string');
    // JSON Schema counts code points, not UTF-16 units.
    final length = v.runes.length;
    if (minLength != null && length < minLength) fail(path, 'must have at least $minLength characters');
    if (maxLength != null && length > maxLength) fail(path, 'must have at most $maxLength characters');
    // JSON Schema patterns are not anchored: a match anywhere is enough.
    if (pattern != null && !pattern.hasMatch(v)) fail(path, 'must match ${pattern.pattern}');
    return v;
  }

  static int integer(Object? v, String path, {int? minimum, int? maximum}) {
    final int n;
    if (v is int) {
      n = v;
    } else if (v is double && v.isFinite && v == v.truncateToDouble()) {
      n = v.toInt();
    } else {
      fail(path, 'must be an integer');
    }
    if (minimum != null && n < minimum) fail(path, 'must be >= $minimum');
    if (maximum != null && n > maximum) fail(path, 'must be <= $maximum');
    return n;
  }

  /// A JSON number. Integral values are kept as [int] so canonical JSON has no `.0`.
  static num number(Object? v, String path, {num? minimum, num? maximum}) {
    if (v is! num || !v.isFinite) fail(path, 'must be a number');
    final num n = v is double && v == v.truncateToDouble() && v.abs() <= 9007199254740991 ? v.toInt() : v;
    if (minimum != null && n < minimum) fail(path, 'must be >= $minimum');
    if (maximum != null && n > maximum) fail(path, 'must be <= $maximum');
    return n;
  }

  static bool boolean(Object? v, String path) {
    if (v is! bool) fail(path, 'must be a boolean');
    return v;
  }

  static void constant(Object? v, Object expected, String path) {
    if (v != expected) fail(path, 'must be ${jsonEncode(expected)}');
  }

  static T? nullable<T extends Object>(Object? v, String path, T Function(Object?, String) decode) =>
      v == null ? null : decode(v, path);

  static List<T> list<T>(
    Object? v,
    String path,
    T Function(Object?, String) decode, {
    int? minItems,
    int? maxItems,
    bool unique = false,
  }) {
    if (v is! List) fail(path, 'must be an array');
    if (minItems != null && v.length < minItems) fail(path, 'must have at least $minItems items');
    if (maxItems != null && v.length > maxItems) fail(path, 'must have at most $maxItems items');
    if (unique && v.map(jsonEncode).toSet().length != v.length) fail(path, 'items must be unique');
    return List.unmodifiable([for (var i = 0; i < v.length; i++) decode(v[i], '$path/$i')]);
  }

  static Map<String, T> map<T>(Object? v, String path, T Function(Object?, String) decode, {int? maxProperties}) {
    if (v is! Map) fail(path, 'must be an object');
    if (maxProperties != null && v.length > maxProperties) fail(path, 'must have at most $maxProperties properties');
    final out = <String, T>{};
    for (final MapEntry(:key, :value) in v.entries) {
      if (key is! String) fail(path, 'keys must be strings');
      out[key] = decode(value, '$path/$key');
    }
    return Map.unmodifiable(out);
  }

  /// JSON Schema `anyOf`: the first option that accepts the value.
  static T anyOf<T>(Object? v, String path, List<T Function(Object?, String)> options) {
    final reasons = <String>[];
    for (final option in options) {
      try {
        return option(v, path);
      } on ContractViolation catch (e) {
        reasons.add(e.message);
      }
    }
    fail(path, 'must match one of: ${reasons.join('; ')}');
  }

  static final _rfc3339 = RegExp(r'^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2})$');

  /// An RFC 3339 date-time, returned in UTC.
  static DateTime instant(Object? v, String path) {
    final s = string(v, path);
    final parsed = _rfc3339.hasMatch(s) ? DateTime.tryParse(s.toUpperCase()) : null;
    if (parsed == null) fail(path, 'must be an RFC 3339 date-time');
    return parsed.toUtc();
  }

  /// RFC 3339 in UTC, without fractional seconds when they are zero.
  static String instantToJson(DateTime t) {
    final u = t.toUtc();
    final iso = u.toIso8601String();
    return u.millisecond == 0 && u.microsecond == 0 ? '${iso.substring(0, 19)}Z' : iso;
  }

  // `if/then` conditions, checked on the raw JSON object.

  static void requireKey(Map<String, Object?> m, String key, String path, String reason) {
    if (!m.containsKey(key)) fail('$path/$key', 'is required $reason');
  }

  static void constIfPresent(Map<String, Object?> m, String key, Object expected, String path, String reason) {
    if (m.containsKey(key) && m[key] != expected) fail('$path/$key', 'must be ${jsonEncode(expected)} $reason');
  }

  static void matchIfPresent(Map<String, Object?> m, String key, RegExp pattern, String path, String reason) {
    final v = m[key];
    if (m.containsKey(key) && (v is! String || !pattern.hasMatch(v))) {
      fail('$path/$key', 'must match ${pattern.pattern} $reason');
    }
  }

  /// Tuple to JSON: drops the trailing optional items that are absent ([unset]).
  static List<Object?> trimTuple(List<Object?> items, int required) {
    var end = items.length;
    while (end > required && identical(items[end - 1], unset)) {
      end--;
    }
    final out = items.sublist(0, end);
    if (out.any((e) => identical(e, unset))) {
      throw ArgumentError('An optional tuple item is absent but a later one is present');
    }
    return out;
  }

  /// Deep equality for JSON-like values (lists and maps compared by content).
  static bool eq(Object? a, Object? b) {
    if (a is List && b is List) {
      if (a.length != b.length) return false;
      for (var i = 0; i < a.length; i++) {
        if (!eq(a[i], b[i])) return false;
      }
      return true;
    }
    if (a is Map && b is Map) {
      if (a.length != b.length) return false;
      for (final k in a.keys) {
        if (!b.containsKey(k) || !eq(a[k], b[k])) return false;
      }
      return true;
    }
    return a == b;
  }

  /// Hash consistent with [eq].
  static int hash(Object? v) {
    if (v is List) return Object.hashAll(v.map(hash));
    if (v is Map) {
      return Object.hashAllUnordered(v.entries.map((e) => Object.hash(e.key, hash(e.value))));
    }
    return v.hashCode;
  }
}

final class _Unset {
  const _Unset();
}

/// The value of an optional property that may also be `null` in JSON.
///
/// In a model, a field of type `Nullable<T>?` is `null` when the property is absent,
/// and `Nullable(null)` when it is present with JSON `null` (e.g. `"cy": null`), so the
/// canonical JSON keeps the difference.
final class Nullable<T extends Object> {
  const Nullable(this.value);

  final T? value;

  @override
  bool operator ==(Object other) => other is Nullable<T> && other.value == value;

  @override
  int get hashCode => value.hashCode;

  @override
  String toString() => 'Nullable($value)';
}
