import '../runtime/json.dart';
import 'lisbon_date.dart';

/// A calendar month (`YYYY-MM`).
final class YearMonth implements Comparable<YearMonth> {
  YearMonth(this.year, this.month) {
    if (month < 1 || month > 12) throw ArgumentError('Invalid month $year-$month');
  }

  factory YearMonth.parse(String text) {
    final m = _pattern.firstMatch(text);
    if (m == null) throw FormatException('Not a YYYY-MM month', text);
    return YearMonth(int.parse(m.group(1)!), int.parse(m.group(2)!));
  }

  factory YearMonth.fromJson(Object? json, [String path = r'$']) {
    final s = J.string(json, path);
    final m = _pattern.firstMatch(s);
    if (m == null) J.fail(path, 'must be a month YYYY-MM');
    return YearMonth(int.parse(m.group(1)!), int.parse(m.group(2)!));
  }

  static final _pattern = RegExp(r'^(\d{4})-(0[1-9]|1[0-2])$');

  final int year;
  final int month;

  int get lengthInDays => DateTime.utc(year, month + 1, 0).day;

  LisbonDate get firstDay => LisbonDate(year, month, 1);
  LisbonDate get lastDay => LisbonDate(year, month, lengthInDays);

  YearMonth addMonths(int months) {
    final index = year * 12 + (month - 1) + months;
    return YearMonth(index ~/ 12, index % 12 + 1);
  }

  bool isBefore(YearMonth other) => compareTo(other) < 0;
  bool isAfter(YearMonth other) => compareTo(other) > 0;

  String toJson() => toString();

  @override
  int compareTo(YearMonth other) => (year * 12 + month).compareTo(other.year * 12 + other.month);

  @override
  bool operator ==(Object other) => other is YearMonth && other.year == year && other.month == month;

  @override
  int get hashCode => Object.hash(year, month);

  @override
  String toString() => '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}';
}
