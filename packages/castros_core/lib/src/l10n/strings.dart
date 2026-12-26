/// pt-PT texts shared by the apps. App-specific texts live in each app.
abstract final class CoreStrings {
  static const signInTitle = 'Entrar';
  static const signInWithGoogle = 'Entrar com Google';
  static const signInEmulator = 'Conta de teste (emulador)';
  static const emulatorEmailLabel = 'E-mail da conta de teste';
  static const signInCanceled = 'Início de sessão cancelado.';
  static const signInFailed = 'Não foi possível entrar. Tente novamente.';
  static const signInOffline = 'Sem ligação. Ligue-se à internet para entrar.';
  static const googleNotConfigured = 'O início de sessão com Google ainda não está configurado nesta build.';
  static const checking = 'A verificar o acesso…';
  static const loading = 'A carregar…';
  static const noAccessTitle = 'Sem acesso';
  static String noAccess(String? email) =>
      'A conta ${email ?? 'escolhida'} não tem acesso a esta app. A sessão foi terminada.';
  static const useAnotherAccount = 'Usar outra conta';
  static const sessionEnded = 'A sessão terminou. Entre novamente.';
  static const signOut = 'Terminar sessão';
  static const signingOut = 'A terminar sessão…';
  static const signOutConfirmTitle = 'Terminar sessão?';
  static const signOutConfirmBody =
      'Os dados guardados neste telemóvel são apagados. Alterações ainda por sincronizar perdem-se.';
  static String signOutLosesFiles(int count) => count == 1
      ? '1 ficheiro ainda não foi enviado para o Google Drive e perde-se.'
      : '$count ficheiros ainda não foram enviados para o Google Drive e perdem-se.';
  static const pendingSync = 'Por sincronizar';
  static const loadFailed = 'Não foi possível ler os dados.';
  static const writeRefused = 'O servidor recusou uma alteração. Confirme os dados.';
  static String invalidDocuments(int count) =>
      count == 1 ? 'Há 1 registo que não foi possível ler.' : 'Há $count registos que não foi possível ler.';
  static const undo = 'Desfazer';
  static const cancel = 'Cancelar';
  static const settings = 'Definições';
  static const theme = 'Tema';
  static const themeLight = 'Claro';
  static const themeDark = 'Escuro';
  static const themeSystem = 'Sistema';
  static const account = 'Conta';
  static const lockedTitle = 'App bloqueada';
  static const unlock = 'Desbloquear';
  static const unlockReason = 'Confirme a sua identidade para abrir a app';
  static const unlockHint = 'Use a impressão digital ou o PIN do telemóvel';
  static const noDeviceLock =
      'Configure um bloqueio de ecrã (PIN, padrão ou impressão digital) no telemóvel para usar esta app.';
  static const unlockLockedOut = 'Demasiadas tentativas. Aguarde e tente novamente.';
  static const unlockFailed = 'Não foi possível confirmar a identidade.';
  static const amountRequired = 'Indique o valor.';
  static const amountInvalid = 'Valor inválido. Exemplo: 1234,56';
  static const amountNegative = 'O valor não pode ser negativo.';
  static String comingSoon(String release) => 'Em construção. Este módulo chega no $release.';
}
