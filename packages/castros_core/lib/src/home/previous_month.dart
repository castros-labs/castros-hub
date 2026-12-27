import 'package:castros_contracts/castros_contracts.dart';

/// What the month so far is compared with: the previous one up to the same day, or all of it on the
/// last day of this month or on a day that the previous one does not have.
final class PreviousMonth {
  factory PreviousMonth.of(LisbonDate today) {
    final before = today.yearMonth.addMonths(-1);
    final isWhole = today.day >= before.lengthInDays || today.day == today.yearMonth.lengthInDays;
    return PreviousMonth._(isWhole ? before.lastDay : LisbonDate(before.year, before.month, today.day));
  }

  const PreviousMonth._(this.until);

  /// The last day that counts.
  final LisbonDate until;

  YearMonth get month => until.yearMonth;
  bool get isWhole => until.day == month.lengthInDays;
}
