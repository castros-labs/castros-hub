import { noticeUndo as noticeUndoWith } from '../../../core/attempt.ts';
import { TechError, type TechIssue } from '../../../domain/tech/refusal.ts';

/** The app says the same (castros-tech lib/app/strings.dart). */
const ISSUES: Record<TechIssue, string> = {
  statusChange: 'Esta mudança de estado já não é possível.',
  workOrderChanged: 'A reparação foi alterada entretanto. Nada foi gravado: veja como ficou e tente outra vez.',
  refundTooHigh: 'O cliente ficaria com mais dinheiro devolvido do que pagou.',
  orderedQuantity: 'Uma peça deste orçamento já foi comprada noutra quantidade. Para comprar mais, junte outra linha ao orçamento, na app.',
  stockUsed: 'Uma das peças já saiu do stock para outra reparação.',
  partHasClaim: 'Uma das peças tem uma reclamação ao fornecedor. Elimine primeiro a reclamação, na app, em Mais → Reclamações.',
  paymentChanged: 'Este movimento foi alterado entretanto. Nada foi gravado: veja como ficou e tente outra vez.',
  gone: 'Esta reparação já não existe: foi eliminada noutro aparelho.',
};

export const errorText = (error: unknown): string =>
  error instanceof TechError ? ISSUES[error.issue] : 'Não foi possível guardar. Verifique a ligação e tente outra vez.';

export const noticeUndo = (text: string, undo: () => Promise<void>) =>
  noticeUndoWith(text, undo, errorText, (error) => error instanceof TechError);
