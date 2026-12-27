import 'package:castros_contracts/castros_contracts.dart';

import '../home/previous_month.dart';
import 'format.dart';

/// pt-PT texts that compare the month so far with the previous one.
abstract final class Comparison {
  /// `menos 45,00 € do que a 10 de novembro`.
  static String amount(Money difference, PreviousMonth previous) =>
      of(difference.cents, PtFormat.money(difference.abs()), previous);

  /// [size] is the [difference] without its sign, in words.
  static String of(int difference, String size, PreviousMonth previous) => difference == 0
      ? 'O mesmo que ${_since(previous)}'
      : '${difference < 0 ? 'menos' : 'mais'} $size do que ${_since(previous)}';

  /// `a 10 de novembro`, or `em novembro` when all of it counts.
  static String _since(PreviousMonth previous) {
    final PreviousMonth(:until, :isWhole) = previous;
    return isWhole ? 'em ${PtFormat.monthName(until.month)}' : 'a ${until.day} de ${PtFormat.monthName(until.month)}';
  }
}
