final _separators = RegExp(r'[\s().-]');
final _portuguese = RegExp(r'^[239]\d{8}$');
final _e164 = RegExp(r'^\+[1-9]\d{7,14}$');

/// A phone number as people write it → E.164, or null when it is not clear which number it is
/// (RF-TECH-01). Nine digits are a Portuguese number; any other needs its country code.
/// Vector: `phone-numbers.json`.
String? normalizePhone(String text) {
  final digits = text.replaceAll(_separators, '').replaceFirst(RegExp('^00'), '+');
  final phone = _portuguese.hasMatch(digits) ? '+351$digits' : digits;
  return _e164.hasMatch(phone) ? phone : null;
}
