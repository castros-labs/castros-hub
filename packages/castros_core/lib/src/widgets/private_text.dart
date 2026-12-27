import 'package:material_ui/material_ui.dart';

/// Something only for the owner on a "Hoje" screen: "•••" while [isHidden].
class PrivateText extends StatelessWidget {
  const PrivateText(this.text, {super.key, required this.isHidden, this.style});

  static const hidden = '•••';

  final String text;
  final bool isHidden;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) =>
      isHidden ? Text(hidden, style: style, semanticsLabel: 'Valor escondido') : Text(text, style: style);
}

/// The eye at the top of a "Hoje" screen.
class PrivacyButton extends StatelessWidget {
  const PrivacyButton({super.key, required this.isHidden, required this.onPressed});

  final bool isHidden;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => IconButton(
    icon: Icon(isHidden ? Icons.visibility_off_outlined : Icons.visibility_outlined),
    tooltip: isHidden ? 'Mostrar valores' : 'Esconder valores',
    onPressed: onPressed,
  );
}
