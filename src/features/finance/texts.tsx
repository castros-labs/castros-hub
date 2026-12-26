// pt-PT texts used by more than one page of the module. The app says the same (lib/app/strings.dart).
import type { ReactNode } from 'react';
import type {
  FinanceAccountType,
  FinanceCategoryGroup,
  FinancePaymentMethodKind,
  FinanceStatementStatus,
  FinanceTransactionType,
} from '../../contracts/index.ts';
import { formatCents, formatDate, monthName } from '../../core/i18n/format.ts';
import type { MonthComparison } from '../../domain/finance/month.ts';
import type { CardBill } from '../../domain/finance/statements.ts';
import type { Flow } from '../../domain/finance/transactions.ts';
import { dayOf } from '../../domain/shared/dates.ts';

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

export const counted = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "a 10 de novembro", or "em novembro" when all of it counts. */
export function comparedSince({ previousDate, isWholeMonth }: MonthComparison): string {
  return isWholeMonth ? `em ${monthName(previousDate)}` : `a ${dayOf(previousDate)} de ${monthName(previousDate)}`;
}

function compared(difference: number, size: string, since: string): string {
  return difference === 0 ? `O mesmo que ${since}` : `${difference < 0 ? 'Menos' : 'Mais'} ${size} do que ${since}`;
}

export const comparedAmount = (cents: number, since: string) => compared(cents, formatCents(Math.abs(cents)), since);

export const comparedPoints = (points: number, since: string) =>
  compared(points, counted(Math.abs(points), 'ponto', 'pontos'), since);

/** Balance with a third party. */
export function thirdPartyBalance(cents: number): string {
  if (cents === 0) return 'Contas certas';
  return cents > 0 ? `Deve-me ${formatCents(cents)}` : `Devo ${formatCents(-cents)}`;
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">{children}</p>
);

export function InvalidNotice({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p role="alert" className="text-destructive text-sm">
      {count === 1 ? 'Há 1 registo que não foi possível ler.' : `Há ${count} registos que não foi possível ler.`} Confirme na app.
    </p>
  );
}
