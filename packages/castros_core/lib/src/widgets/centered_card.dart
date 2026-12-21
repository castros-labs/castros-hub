import 'package:material_ui/material_ui.dart';

/// Full-screen centred card used by the sign-in, no-access, loading and lock screens.
class CenteredCard extends StatelessWidget {
  const CenteredCard({super.key, required this.title, this.icon, this.children = const []});

  final String title;
  final IconData? icon;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surface,
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 400),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (icon != null) Icon(icon, size: 40, color: theme.colorScheme.primary),
                  if (icon != null) const SizedBox(height: 16),
                  Text(title, style: theme.textTheme.headlineSmall, textAlign: TextAlign.center),
                  for (final child in children) ...[const SizedBox(height: 16), child],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
