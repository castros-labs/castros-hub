import 'dart:math';

/// The single-use token of a Castro's Tech test session, read by Castro's Test from
/// the pairing QR `CTP1:{token}` or typed by hand (RF-TEST-44).
///
/// It carries no WO number, name or phone: it only means something in the owner's Firestore.
final class PairingToken {
  const PairingToken._(this.value);

  /// A random token for a new test session.
  factory PairingToken.random([Random? random]) {
    final r = random ?? Random.secure();
    return PairingToken._(String.fromCharCodes(List.generate(12, (_) => _alphabet.codeUnitAt(r.nextInt(64)))));
  }

  static const _alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  static final _token = RegExp(r'^[A-Za-z0-9_-]{12}$');
  static final _qr = RegExp(r'^CTP1:([A-Za-z0-9_-]{12})$');

  /// The 12 characters `[A-Za-z0-9_-]`, as stored in `pt` of the QR report.
  final String value;

  /// A bare token, or null when it is not 12 characters of `[A-Za-z0-9_-]`.
  static PairingToken? tryParse(String token) => _token.hasMatch(token) ? PairingToken._(token) : null;

  /// The content of a pairing QR. Null for any other QR ("Não é um QR de emparelhamento").
  static PairingToken? parseQr(String raw) {
    final m = _qr.firstMatch(raw);
    return m == null ? null : PairingToken._(m.group(1)!);
  }

  /// A code typed by hand, as shown by the Tech (`k3J9-xQ2m-Lp_A`). Letters are case-sensitive;
  /// spaces are ignored, and so are the dashes that separate the groups of four.
  ///
  /// The token alphabet itself contains `-`, so a dash is only dropped when it sits between
  /// groups (positions 5 and 10) or when dropping every dash leaves exactly 12 characters.
  static PairingToken? parseTyped(String typed) {
    final s = typed.replaceAll(RegExp(r'\s'), '');
    if (s.length == 14 && s[4] == '-' && s[9] == '-') {
      return tryParse(s.substring(0, 4) + s.substring(5, 9) + s.substring(10));
    }
    return tryParse(s) ?? tryParse(s.replaceAll('-', ''));
  }

  /// Content of the pairing QR shown by the Tech.
  String toQr() => 'CTP1:$value';

  /// Typed form shown below the QR, in groups of four: `k3J9-xQ2m-Lp_A`.
  String toTypedGroups() => '${value.substring(0, 4)}-${value.substring(4, 8)}-${value.substring(8)}';

  @override
  bool operator ==(Object other) => other is PairingToken && other.value == value;

  @override
  int get hashCode => value.hashCode;

  @override
  String toString() => 'PairingToken($value)';
}
