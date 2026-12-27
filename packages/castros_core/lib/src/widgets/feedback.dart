import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../l10n/strings.dart';

/// Above the ＋ and "Guardar" buttons. Over them, the tap for the next entry would land on
/// "Desfazer" and delete the last one.
const _aboveButtons = EdgeInsets.fromLTRB(16, 0, 16, 96);

void showMessage(BuildContext context, String text) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text), behavior: SnackBarBehavior.floating, margin: _aboveButtons));
}

/// Message with "Desfazer" for 10 seconds (RF-FIN-20). It outlives the page that shows it.
/// [onExpired] is told when it can no longer be taken back.
void showUndo(BuildContext context, String text, VoidCallback undo, {VoidCallback? onExpired}) {
  final shown = (ScaffoldMessenger.of(context)..hideCurrentSnackBar()).showSnackBar(
    SnackBar(
      content: Text(text),
      behavior: SnackBarBehavior.floating,
      margin: _aboveButtons,
      duration: const Duration(seconds: 10),
      persist: false,
      action: SnackBarAction(label: CoreStrings.undo, onPressed: undo),
    ),
  );
  if (onExpired != null) {
    unawaited(
      shown.closed.then((reason) {
        if (reason != SnackBarClosedReason.action) onExpired();
      }),
    );
  }
}

/// A question before something that cannot be taken back. Closing it is a no.
Future<bool> confirm(
  BuildContext context, {
  required String title,
  required String body,
  required String action,
  String dismiss = CoreStrings.cancel,
}) async {
  final confirmed = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: Text(dismiss)),
        FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(action)),
      ],
    ),
  );
  return confirmed ?? false;
}
