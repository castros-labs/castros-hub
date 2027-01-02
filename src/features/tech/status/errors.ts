import { noticeUndo as noticeUndoWith } from '../../../core/attempt.ts';
import { TechError, type TechIssue } from '../../../domain/tech/refusal.ts';

/** The app says the same (castros-tech lib/app/strings.dart). */
const ISSUES: Record<TechIssue, string> = {
  statusChange: 'Esta mudança de estado já não é possível.',
  workOrderChanged: 'A reparação foi alterada entretanto. Nada foi gravado: veja como ficou e tente outra vez.',
  quoteChanged: 'O orçamento ou o estado desta reparação foi alterado entretanto noutro aparelho. Nada foi gravado.',
  refundTooHigh: 'O cliente ficaria com mais dinheiro devolvido do que pagou.',
  orderedQuantity: 'Uma peça deste orçamento já foi comprada noutra quantidade. Para comprar mais, junte outra peça ao orçamento.',
  stockUsed: 'Uma das peças já saiu do stock para outra reparação.',
  partHasClaim: 'Uma das peças tem uma reclamação ao fornecedor. Elimine primeiro a reclamação, na app, em Mais → Reclamações.',
  partHasInvoice: 'Esta compra tem uma fatura guardada. Anule-a na app, que também tira o ficheiro do Google Drive.',
  paymentChanged: 'Este movimento foi alterado entretanto. Nada foi gravado: veja como ficou e tente outra vez.',
  gone: 'Esta reparação já não existe: foi eliminada noutro aparelho.',
  fieldsChanged: 'Estes dados foram alterados entretanto noutro aparelho. Nada foi gravado.',
  codeChanged: 'O código deste equipamento foi alterado entretanto. Nada foi gravado: veja como ficou e tente outra vez.',
  priceGone: 'Esta peça já não existe: foi juntada a outra.',
  clientGone: 'Este cliente já não existe: foi eliminado noutro aparelho.',
  deviceGone: 'Este equipamento já não existe: foi eliminado noutro aparelho.',
  supplierGone: 'Este fornecedor já não existe.',
  supplierExists: 'Já existe um fornecedor com esse nome. Se estiver arquivado, reponha-o.',
  recommendsItself: 'Um cliente não pode recomendar-se a si próprio.',
  clientHasWorkOrders: 'Este cliente tem reparações registadas e não pode ser eliminado.',
  clientRecommendedOthers: 'Este cliente recomendou outros e não pode ser eliminado.',
  deviceHasWorkOrders: 'Este equipamento tem reparações registadas e não pode ser eliminado.',
  workOrderInProgress: 'Esta reparação já avançou e não pode ser eliminada. Conclua-a como cancelada.',
  hasPayments: 'Esta reparação tem dinheiro registado. Anule primeiro os movimentos.',
  hasPurchases: 'Esta reparação tem peças compradas. Anule primeiro as compras.',
  hasStockParts: 'Esta reparação tem peças do stock. Devolva-as primeiro ao stock.',
  hasFiles: 'Esta reparação tem fotografias ou documentos. Elimine-a na app, que também os tira do Google Drive.',
};

export const issueText = (issue: TechIssue) => ISSUES[issue];

/** Of an error text: seeing the form again with what is stored now solves it. */
export const isOutdated = (text: string) => text === ISSUES.fieldsChanged || text === ISSUES.quoteChanged;

export const errorText = (error: unknown): string =>
  error instanceof TechError ? issueText(error.issue) : 'Não foi possível guardar. Verifique a ligação e tente outra vez.';

export const noticeUndo = (text: string, undo: () => Promise<void>) =>
  noticeUndoWith(text, undo, errorText, (error) => error instanceof TechError);
