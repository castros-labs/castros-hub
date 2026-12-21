import '../runtime/json.dart';
import 'year_month.dart';

/// A calendar date in Europe/Lisbon (`YYYY-MM-DD`), with no time and no zone arithmetic.
///
/// Turning an instant into a Lisbon date needs time zone data and lives in the apps.
final class LisbonDate implements Comparable<LisbonDate> {
  /// Throws [ArgumentError] for impossible dates such as 2026-02-30.
  LisbonDate(this.year, this.month, this.day) {
    if (month < 1 || month > 12 || day < 1 || day > YearMonth(year, month).lengthInDays) {
      throw ArgumentError('Invalid date $year-$month-$day');
    }
  }

  /// Parses `YYYY-MM-DD` strictly (calendar-valid dates only).
  factory LisbonDate.parse(String text) {
    final m = _pattern.firstMatch(text);
    if (m == null) throw FormatException('Not a YYYY-MM-DD date', text);
    try {
      return LisbonDate(int.parse(m.group(1)!), int.parse(m.group(2)!), int.parse(m.group(3)!));
    } on ArgumentError {
      throw FormatException('Not a calendar date', text);
    }
  }

  factory LisbonDate.fromJson(Object? json, [String path = r'$']) {
    final s = J.string(json, path);
    try {
      return LisbonDate.parse(s);
    } on FormatException {
      J.fail(path, 'must be a calendar date YYYY-MM-DD');
    }
  }

  static final _pattern = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$');

  final int year;
  final int month;
  final int day;

  YearMonth get yearMonth => YearMonth(year, month);

  /// ISO weekday: 1 = Monday … 7 = Sunday.
  int get weekday => _utc.weekday;

  DateTime get _utc => DateTime.utc(year, month, day);

  LisbonDate addDays(int days) {
    final d = _utc.add(Duration(days: days));
    return LisbonDate(d.year, d.month, d.day);
  }

  /// Days from this date to [other] (negative when [other] is earlier).
  int daysUntil(LisbonDate other) => other._utc.difference(_utc).inDays;

  bool isBefore(LisbonDate other) => compareTo(other) < 0;
  bool isAfter(LisbonDate other) => compareTo(other) > 0;

  String toJson() => toString();

  @override
  int compareTo(LisbonDate other) =>
      (year * 10000 + month * 100 + day).compareTo(other.year * 10000 + other.month * 100 + other.day);

  @override
  bool operator ==(Object other) =>
      other is LisbonDate && other.year == year && other.month == month && other.day == day;

  @override
  int get hashCode => Object.hash(year, month, day);

  @override
  String toString() =>
      '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';
}
