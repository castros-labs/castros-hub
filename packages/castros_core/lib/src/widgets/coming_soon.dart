import 'package:material_ui/material_ui.dart';

import '../l10n/strings.dart';

/// Placeholder for screens that arrive in a later release.
class ComingSoon extends StatelessWidget {
  const ComingSoon({super.key, required this.title, required this.release, this.description});

  final String title;
  final String release;
  final String? description;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        Text(release, style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.primary)),
        const SizedBox(height: 4),
        Text(title, style: theme.textTheme.headlineMedium),
        if (description != null) ...[const SizedBox(height: 8), Text(description!, style: theme.textTheme.bodyLarge)],
        const SizedBox(height: 24),
        Card.filled(
          child: Padding(padding: const EdgeInsets.all(16), child: Text(CoreStrings.comingSoon(release))),
        ),
      ],
    );
  }
}
