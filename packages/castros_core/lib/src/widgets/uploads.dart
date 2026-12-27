import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../drive/drive_uploads.dart';
import '../drive/upload_database.dart';
import 'feedback.dart';

/// How an app calls its files, such as "fatura", "faturas" and "enviada".
typedef UploadWords = ({String one, String many, String sent});

/// Why [upload] is still on the phone. [wifiOnly] is about videos.
String uploadState(Upload upload, {bool wifiOnly = false}) => switch (upload.issue) {
  UploadIssue.authorization => 'Falta autorizar o Google Drive.',
  UploadIssue.network =>
    upload.state == UploadState.failed
        ? 'Não foi possível falar com o Google Drive.'
        : upload.isVideo
        ? '${_sent(upload)}Continua sozinho.'
        : 'Volta a tentar sozinha.',
  UploadIssue.quota => 'O Google Drive está cheio.',
  UploadIssue.disabled => 'A Google Drive API não está ativa no projeto.',
  UploadIssue.rejected => 'O Google Drive recusou o pedido.',
  UploadIssue.missingFile => 'O ficheiro já não está neste telemóvel.',
  null when upload.state == UploadState.blocked => 'Espera pelo número definitivo.',
  null when upload.isVideo && upload.sentBytes > 0 => '${_sent(upload)}${wifiOnly ? 'Segue por Wi-Fi.' : ''}'.trim(),
  null when upload.isVideo && wifiOnly => 'À espera de Wi-Fi.',
  null => upload.kind == UploadKind.trash ? 'Vai para o lixo do Google Drive.' : 'Segue assim que houver rede.',
};

String _sent(Upload video) => video.sentBytes == 0 ? '' : '${video.sentBytes * 100 ~/ video.sizeBytes}% enviado. ';

/// What needs the owner, for "Atenção". [openUploads] goes to the [UploadsPage].
List<Widget> uploadNotices(
  BuildContext context,
  WidgetRef ref, {
  required UploadWords words,
  required VoidCallback openUploads,
}) {
  final uploads = ref.watch(uploadsProvider).value ?? const [];
  final unauthorized = uploads.where((item) => item.issue == UploadIssue.authorization).length;
  final failed = uploads.where((item) => item.state == UploadState.failed).length;
  final error = Theme.of(context).colorScheme.error;
  return [
    if (unauthorized > 0)
      ListTile(
        leading: Icon(Icons.cloud_off_outlined, color: error),
        title: const Text('Autorizar o Google Drive'),
        subtitle: Text(unauthorized == 1 ? '1 ${words.one} à espera' : '$unauthorized ${words.many} à espera'),
        onTap: () async {
          final isAuthorized = await ref.read(driveUploadsProvider).authorize();
          if (!isAuthorized && context.mounted) showMessage(context, 'O Google Drive não ficou autorizado.');
        },
      ),
    if (failed > 0)
      ListTile(
        leading: Icon(Icons.sync_problem, color: error),
        title: Text(
          failed == 1 ? '1 ${words.one} não foi ${words.sent}' : '$failed ${words.many} não foram ${words.sent}s',
        ),
        subtitle: const Text('Repetir ou descartar'),
        trailing: const Icon(Icons.chevron_right),
        onTap: openUploads,
      ),
  ];
}

/// What waits for Google Drive on this phone, and what failed (RF-HUB-16).
class UploadsPage extends ConsumerWidget {
  const UploadsPage({super.key, required this.title, required this.discardText, required this.onDiscard});

  final String title;

  /// What is lost with "Descartar".
  final String Function(Upload upload) discardText;
  final Future<void> Function(Upload upload) onDiscard;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final uploads = ref.watch(uploadsProvider).value;
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: uploads == null
          ? const Center(child: CircularProgressIndicator())
          : uploads.isEmpty
          ? const Center(
              child: Padding(padding: EdgeInsets.all(32), child: Text('Nada por enviar.')),
            )
          : ListView(children: [for (final upload in uploads) _tile(context, ref, upload)]),
    );
  }

  Widget _tile(BuildContext context, WidgetRef ref, Upload upload) {
    final isFailed = upload.state == UploadState.failed;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ListTile(
          leading: Icon(
            upload.kind == UploadKind.trash ? Icons.delete_outline : Icons.cloud_upload_outlined,
            color: isFailed ? Theme.of(context).colorScheme.error : null,
          ),
          title: Text(upload.name),
          subtitle: Text(uploadState(upload, wifiOnly: ref.watch(driveUploadsProvider).videosWifiOnly)),
        ),
        if (isFailed)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: OverflowBar(
              alignment: MainAxisAlignment.end,
              spacing: 8,
              children: [
                TextButton(onPressed: () => unawaited(_discard(context, upload)), child: const Text('Descartar')),
                FilledButton.tonal(
                  onPressed: () => unawaited(ref.read(driveUploadsProvider).retry(upload)),
                  child: const Text('Repetir'),
                ),
              ],
            ),
          ),
      ],
    );
  }

  Future<void> _discard(BuildContext context, Upload upload) async {
    final confirmed = await confirm(context, title: 'Descartar?', body: discardText(upload), action: 'Descartar');
    if (confirmed) await onDiscard(upload);
  }
}
