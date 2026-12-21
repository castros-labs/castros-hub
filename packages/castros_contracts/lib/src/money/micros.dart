import '../runtime/json.dart';

/// A non-integer quantity as an integer number of millionths (value × 10^6).
///
/// Used for quantities and unit prices that need more precision than cents.
final class Micros implements Comparable<Micros> {
  const Micros(this.value);

  /// Whole units.
  Micros.fromInt(int units) : value = units * scale;

  /// Parses `12.5`, `0,000001` or `-3`. At most six decimal places; nothing is rounded.
  factory Micros.parse(String text) {
    final m = _decimal.firstMatch(text.trim());
    if (m == null) throw FormatException('Not a decimal with at most 6 places', text);
    final units = int.parse(m.group(2)!);
    final fraction = int.parse((m.group(3) ?? '').padRight(6, '0'));
    final abs = units * scale + fraction;
    return Micros(m.group(1) == '-' ? -abs : abs);
  }

  factory Micros.fromJson(Object? json, [String path = r'$']) => Micros(J.integer(json, path, minimum: 0));

  static const int scale = 1000000;
  static const zero = Micros(0);
  static final _decimal = RegExp(r'^([+-]?)(\d+)(?:[.,](\d{1,6}))?$');

  final int value;

  Micros operator +(Micros other) => Micros(value + other.value);
  Micros operator -(Micros other) => Micros(value - other.value);

  int toJson() => value;

  @override
  int compareTo(Micros other) => value.compareTo(other.value);

  @override
  bool operator ==(Object other) => other is Micros && other.value == value;

  @override
  int get hashCode => value.hashCode;

  /// Decimal text with the trailing zeros removed, e.g. `12.5`.
  @override
  String toString() {
    final sign = value < 0 ? '-' : '';
    final abs = value.abs();
    final fraction = (abs % scale).toString().padLeft(6, '0').replaceFirst(RegExp(r'0+$'), '');
    return '$sign${abs ~/ scale}${fraction.isEmpty ? '' : '.$fraction'}';
  }
}
