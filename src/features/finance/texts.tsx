// pt-PT texts used by more than one page of the module. The app says the same (lib/app/strings.dart).
import type {
  FinanceAccountType,
  FinanceCategoryGroup,
  FinancePaymentMethodKind,
  FinanceStatementStatus,
  FinanceTransactionType,
} from '../../contracts/index.ts';
import { formatCents, formatDate } from '../../core/i18n/format.ts';
import type { CardBill } from '../../domain/finance/statements.ts';
import type { Flow } from '../../domain/finance/transactions.ts';

export { Empty, InvalidNotice } from '../../components/states.tsx';
export { comparedAmount, comparedPoints, comparedSince } from '../../core/i18n/compare.ts';
export { counted } from '../../domain/shared/text.ts';

export const UNCATEGORIZED_LABEL = 'Por categorizar';

export const FLOW_LABELS: Record<Flow, string> = {
  income: 'Rendimentos',
  expense: 'Gastos',
  activity: 'Atividades',
  neutral: 'Transferências e outros',
};

export const TYPE_LABELS: Record<FinanceTransactionType, string> = {
  expense: 'Despesa',
  income: 'Receita',
  transfer: 'Transferência',
  investment: 'Investimento',
  settlement: 'Acerto',
};

export const ACCOUNT_LABELS: Record<FinanceAccountType, string> = {
  cash: 'Numerário',
  checking: 'Conta à ordem',
  broker: 'Corretora',
  emergencyFund: 'Fundo de emergência',
  savingsCertificates: 'Certificados de Aforro',
  ppr: 'PPR',
  creditCard: 'Cartão de crédito',
};

export const METHOD_LABELS: Record<FinancePaymentMethodKind, string> = {
  cash: 'Numerário',
  debitCard: 'Cartão de débito',
  creditCard: 'Cartão de crédito',
  mbway: 'MB Way',
  transfer: 'Transferência',
  directDebit: 'Débito direto',
};

export const GROUP_LABELS: Record<FinanceCategoryGroup, string> = {
  essentials: 'Essenciais',
  lifestyle: 'Estilo de vida',
  activities: 'Atividades',
  income: 'Rendimentos',
  neutral: 'Neutras',
};

const STATEMENT_LABELS: Record<FinanceStatementStatus, string> = {
  open: 'Em curso',
  closed: 'Por pagar',
  paid: 'Pago',
};

/** "Por pagar desde 16/11/2026", "Por pagar até…" or "Em curso · paga-se a…". */
export function billText({ status, paymentDate }: CardBill, today: string): string {
  if (status === 'paid') return STATEMENT_LABELS.paid;
  const date = formatDate(paymentDate);
  if (status === 'open') return `${STATEMENT_LABELS.open} · paga-se a ${date}`;
  return `${STATEMENT_LABELS.closed} ${paymentDate < today ? 'desde' : 'até'} ${date}`;
}

/** Balance with a third party. */
export function thirdPartyBalance(cents: number): string {
  if (cents === 0) return 'Contas certas';
  return cents > 0 ? `Deve-me ${formatCents(cents)}` : `Devo ${formatCents(-cents)}`;
}
