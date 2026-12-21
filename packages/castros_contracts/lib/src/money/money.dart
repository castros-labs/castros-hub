import '../runtime/json.dart';
import 'micros.dart';
import 'rounding.dart';

/// An amount in euro cents. Money is never a floating point value.
///
/// Every operation that can produce fractions of a cent rounds half to even.
final class Money implements Comparable<Money> {
  const Money(this.cents);

  /// Parses `12,34`, `12.34`, `-0.5` or `7` (euros). At most two decimal places.
  factory Money.parseEuros(String text) {
    final m = _euros.firstMatch(text.trim());
    if (m == null) throw FormatException('Not an amount in euros', text);
    final abs = int.parse(m.group(2)!) * 100 + int.parse((m.group(3) ?? '').padRight(2, '0'));
    return Money(m.group(1) == '-' ? -abs : abs);
  }

  /// Decodes a JSON integer (signed cents). The generated models apply the schema range.
  factory Money.fromJson(Object? json, [String path = r'$']) => Money(J.integer(json, path));

  static const zero = Money(0);
  static final _euros = RegExp(r'^([+-]?)(\d+)(?:[.,](\d{1,2}))?$');

  final int cents;

  bool get isZero => cents == 0;
  bool get isNegative => cents < 0;
  bool get isPositive => cents > 0;

  Money operator +(Money other) => Money(cents + other.cents);
  Money operator -(Money other) => Money(cents - other.cents);
  Money operator -() => Money(-cents);
  Money operator *(int factor) => Money(cents * factor);

  bool operator <(Money other) => cents < other.cents;
  bool operator <=(Money other) => cents <= other.cents;
  bool operator >(Money other) => cents > other.cents;
  bool operator >=(Money other) => cents >= other.cents;

  Money abs() => Money(cents.abs());

  /// `cents × quantity`, where the quantity is in micros. Rounded half to even.
  Money timesMicros(Micros quantity) =>
      Money(toIntExact(divHalfEven(BigInt.from(cents) * BigInt.from(quantity.value), BigInt.from(Micros.scale))));

  /// `cents × numerator / denominator` (shares, percentages). Rounded half to even.
  Money ratio(int numerator, int denominator) =>
      Money(toIntExact(divHalfEven(BigInt.from(cents) * BigInt.from(numerator), BigInt.from(denominator))));

  static Money sum(Iterable<Money> amounts) => amounts.fold(zero, (a, b) => a + b);

  int toJson() => cents;

  @override
  int compareTo(Money other) => cents.compareTo(other.cents);

  @override
  bool operator ==(Object other) => other is Money && other.cents == cents;

  @override
  int get hashCode => cents.hashCode;

  /// Plain decimal, e.g. `-12.34`. UI formatting (`-12,34 €`) belongs to the apps' l10n.
  @override
  String toString() {
    final sign = cents < 0 ? '-' : '';
    final abs = cents.abs();
    return '$sign${abs ~/ 100}.${(abs % 100).toString().padLeft(2, '0')}';
  }
}
