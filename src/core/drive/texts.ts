import { DriveAccessError } from './access.ts';
import { DriveError } from './client.ts';

export const TRY_AGAIN = 'Verifique a ligação e tente de novo.';

/** What to tell the owner about something that failed with Google Drive. */
export function driveText(error: unknown): string | undefined {
  if (error instanceof DriveAccessError) {
    switch (error.problem) {
      case 'denied':
        return 'Sem autorização para usar o Google Drive.';
      case 'blocked':
        return 'O browser bloqueou a janela da Google. Permita janelas pop-up para o Hub e tente de novo.';
      case 'unavailable':
        return `Não foi possível falar com a Google. ${TRY_AGAIN}`;
      case 'otherAccount':
        return 'Escolheu outra conta Google. Use a mesma com que entrou no Hub.';
    }
  }
  if (error instanceof DriveError) {
    switch (error.failure) {
      case 'transient':
        return `O Google Drive não respondeu. ${TRY_AGAIN}`;
      case 'unauthorized':
        return 'A autorização do Google Drive terminou. Tente de novo.';
      case 'quota':
        return 'O Google Drive está cheio.';
      case 'disabled':
        return 'A Google Drive API não está ativa neste projeto.';
      case 'rejected':
        return 'O Google Drive recusou o pedido.';
    }
  }
  return undefined;
}
