import 'package:castros_contracts/castros_contracts.dart';
import 'package:flutter/widgets.dart';

/// pt-PT formatting, same rules as the Hub (`src/core/i18n/format.ts`).
abstract final class PtFormat {
  static const locale = Locale('pt', 'PT');
  static const _thinNbsp = '\u202F';
  static const _nbsp = '\u00A0';

  /// Integer cents → `-1 234,56 €` (thousands grouped with a narrow no-break space, also from 1 000).
  static String cents(int cents) {
    final abs = cents.abs();
    final euros = _group((abs ~/ 100).toString());
    final rest = (abs % 100).toString().padLeft(2, '0');
    return '${cents < 0 ? '-' : ''}$euros,$rest$_nbsp€';
  }

  static String money(Money amount) => cents(amount.cents);

  /// Text of an amount inside an input: `1234,56`, without grouping or symbol.
  static String euroInput(Money amount) => amount.toString().replaceAll('.', ',');

  /// `2026-02-01` → `01/02/2026`.
  static String date(LisbonDate date) =>
      '${date.day.toString().padLeft(2, '0')}/${date.month.toString().padLeft(2, '0')}/${date.year}';

  /// `2026-03` → `março de 2026`.
  static String month(YearMonth month) => '${monthName(month.month)} de ${month.year}';

  static String monthName(int month) => _months[month - 1];

  static const _months = [
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', //
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  ];

  static String _group(String digits) {
    final buffer = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) buffer.write(_thinNbsp);
      buffer.write(digits[i]);
    }
    return buffer.toString();
  }
}
