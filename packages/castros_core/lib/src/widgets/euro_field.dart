import 'package:castros_contracts/castros_contracts.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../l10n/format.dart';
import '../l10n/strings.dart';

/// Form field for an amount in euros. It hands over [Money], so no caller ever parses text or
/// touches a floating point value.
class EuroField extends StatefulWidget {
  const EuroField({
    super.key,
    required this.label,
    required this.onChanged,
    this.initialValue,
    this.helperText,
    this.allowNegative = false,
    this.isRequired = true,
    this.autofocus = false,
    this.validator,
  });

  final String label;
  final String? helperText;
  final Money? initialValue;

  /// `null` while the field is empty or does not hold a valid amount.
  final ValueChanged<Money?> onChanged;
  final bool allowNegative;
  final bool isRequired;
  final bool autofocus;

  /// Extra rule for a valid amount; returns the error text.
  final String? Function(Money value)? validator;

  /// `1 234,56`, `1234.5` or `1.234,56` → [Money]; `null` when it is not an amount.
  static Money? parse(String text) {
    var t = text.replaceAll(RegExp(r'[\s€]'), '');
    if (t.contains(',')) t = t.replaceAll('.', '');
    try {
      return Money.parseEuros(t);
    } on FormatException {
      return null;
    }
  }

  @override
  State<EuroField> createState() => _EuroFieldState();
}

class _EuroFieldState extends State<EuroField> {
  late final _controller = TextEditingController(
    text: switch (widget.initialValue) {
      final value? => PtFormat.euroInput(value),
      null => '',
    },
  );

  @override
  void initState() {
    super.initState();
    // Opened to change the amount: typing replaces it.
    if (widget.autofocus) _controller.selection = TextSelection(baseOffset: 0, extentOffset: _controller.text.length);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  String? _validate(String? text) {
    if (text == null || text.trim().isEmpty) return widget.isRequired ? CoreStrings.amountRequired : null;
    final value = EuroField.parse(text);
    if (value == null) return CoreStrings.amountInvalid;
    if (value.isNegative && !widget.allowNegative) return CoreStrings.amountNegative;
    return widget.validator?.call(value);
  }

  @override
  Widget build(BuildContext context) {
    return TextFormField(
      controller: _controller,
      autofocus: widget.autofocus,
      keyboardType: TextInputType.numberWithOptions(decimal: true, signed: widget.allowNegative),
      inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.,\s-]')), LengthLimitingTextInputFormatter(16)],
      decoration: InputDecoration(labelText: widget.label, helperText: widget.helperText, suffixText: '€'),
      validator: _validate,
      onChanged: (text) => widget.onChanged(EuroField.parse(text)),
    );
  }
}
