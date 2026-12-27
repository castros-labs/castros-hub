// What the pages that change transactions share: the documents they need, the texts and "Desfazer".
import { useEffect, useRef, useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import type {
  FinanceAccount,
  FinanceCardStatement,
  FinanceCategory,
  FinanceCategoryRule,
  FinancePaymentMethod,
  FinanceRecurring,
  FinanceThirdParty,
  FinanceTransaction,
} from '../../../contracts/index.ts';
import { formatMonth } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { LedgerError, type LedgerIssue } from '../../../domain/finance/record.ts';
import { monthOf } from '../../../domain/shared/dates.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import {
  accounts,
  cardStatements,
  categories,
  categoryRules,
  paymentMethods,
  recurring,
  settings,
  thirdParties,
} from '../data/finance.ts';
import type { Written } from '../data/ledgerWrites.ts';
import { RuleGone } from '../data/ruleWrites.ts';
import { NOT_SAVED, useEntities, type EntityDoc } from '../entities/entities.ts';

export type Ledger = {
  accounts: Docs<FinanceAccount>;
  methods: Docs<FinancePaymentMethod>;
  categories: Docs<FinanceCategory>;
  people: Docs<FinanceThirdParty>;
  statements: Docs<FinanceCardStatement>;
  rules: Docs<FinanceCategoryRule>;
  recurring: Docs<FinanceRecurring>;
  /** The latest used first. */
  entities: EntityDoc[];
  defaultMethodId: string | undefined;
};

/** Undefined until everything is known: a form that starts without it would choose wrong. */
export function useLedger(): { ledger: Ledger | undefined; failed: boolean } {
  const live = {
    accounts: useLive(accounts),
    methods: useLive(paymentMethods),
    categories: useLive(categories),
    people: useLive(thirdParties),
    statements: useLive(cardStatements),
    rules: useLive(categoryRules),
    recurring: useLive(recurring),
    settings: useLive(settings),
  };
  const { active, failed: noEntities } = useEntities();
  const failed = noEntities || Object.values(live).some((store) => store.failed);
  const { accounts: a, methods, categories: c, people, statements, rules, recurring: r, settings: s } = live;
  if (!a.data || !methods.data || !c.data || !people.data || !statements.data || !rules.data || !r.data || s.data === undefined || !active) {
    return { ledger: undefined, failed };
  }
  return {
    failed,
    ledger: {
      accounts: a.data,
      methods: methods.data,
      categories: c.data,
      people: people.data,
      statements: statements.data,
      rules: rules.data,
      recurring: r.data,
      entities: active.toSorted((x, y) => (y.value.lastUsedAt ?? '').localeCompare(x.value.lastUsedAt ?? '')),
      defaultMethodId: s.data?.defaultPaymentMethodId,
    },
  };
}

/** The amount changes every month. Without its template nobody knows: better to ask than to record the wrong one. */
export function isVariable({ recurringId }: FinanceTransaction, all: Docs<FinanceRecurring> | undefined): boolean {
  return recurringId !== undefined && (all?.find(recurringId)?.variableAmount ?? true);
}

const ISSUES: Record<LedgerIssue, string> = {
  descriptionMissing: 'Indique o comerciante ou escreva uma descrição.',
  dateInFuture: 'A data não pode ser futura.',
  dateBeforeOpening: 'Data anterior à abertura da conta.',
  methodMissing: 'Escolha o método de pagamento.',
  methodNotFound: 'O método escolhido já não existe.',
  accountNotFound: 'A conta escolhida já não existe.',
  sameAccount: 'Escolha duas contas diferentes.',
  cardTransfer: 'Não é possível transferir dinheiro a partir de um cartão de crédito.',
  categoryNotFound: 'Não foi possível ler a categoria deste movimento.',
  categoryNotAllowed: 'Esta categoria não serve para este tipo de movimento.',
  thirdPartyNotFound: 'A pessoa escolhida já não existe.',
  shareNotPossible: 'A parte da outra pessoa não pode ser maior do que o movimento.',
  directionMissing: 'Indique se recebeu ou pagou.',
  cardSettlement: 'Um acerto não pode usar um cartão de crédito.',
  recurringEnded: 'O último mês já passou. Mude «Termina em».',
  recurringChanged: 'Este recorrente foi alterado noutro aparelho. A sua alteração não foi guardada: abra-o outra vez.',
  recurringGone: 'Este recorrente já não existe: foi apagado noutro aparelho.',
  personNameTaken: 'Já existe uma pessoa com este nome.',
  personNotSettled: 'Ainda há contas por acertar com esta pessoa. Só se arquiva com o saldo a zero.',
  personInUse: 'Esta pessoa já tem movimentos. Só pode ser arquivada.',
  personGone: 'Esta pessoa já não existe: foi apagada noutro aparelho.',
  openingDateInFuture: 'A data de abertura não pode ser futura.',
  openingDateAfterTransactions: 'Esta conta já tem movimentos anteriores a essa data. Escolha uma data mais antiga.',
  cardTermsMissing: 'Indique o limite e os dias do cartão.',
  accountGone: 'Esta conta já não existe: foi apagada noutro aparelho.',
  accountInUse: 'Esta conta tem movimentos, métodos de pagamento ou cartões associados. Só pode ser arquivada.',
  cardMethodNeedsCard: 'Um método de cartão de crédito tem de usar uma conta de cartão de crédito.',
  roundUpNotAllowed: 'O Round Up só funciona com contas à ordem ou de corretora.',
  methodGone: 'Este método já não existe: foi apagado noutro aparelho.',
  methodInUse: 'Este método já tem movimentos. Só pode ser arquivado.',
  categoryGone: 'Esta categoria já não existe.',
  systemCategory: 'As categorias do sistema não podem ser arquivadas.',
  orderChanged: 'A lista mudou noutro aparelho. Tente outra vez.',
  receiptExists: 'Este movimento já recebeu uma fatura noutro aparelho. A sua não foi guardada.',
  receiptChanged: 'A fatura mudou noutro aparelho e não foi removida. Veja a que está agora.',
  readOnly: 'Este movimento não se altera aqui.',
  changedMeanwhile: 'Este movimento foi alterado noutro aparelho. A sua alteração não foi guardada.',
  gone: 'Este movimento já não existe: foi eliminado noutro aparelho.',
};

export function errorText(error: unknown): string {
  if (error instanceof LedgerError) return ISSUES[error.issue];
  return error instanceof RuleGone ? 'Esta regra já não existe: foi eliminada noutro aparelho.' : NOT_SAVED;
}

/** When a card purchase counts in another month. */
export const otherMonth = (tx: FinanceTransaction) =>
  tx.accountingMonth === monthOf(tx.transactionDate) ? undefined : `conta em ${formatMonth(tx.accountingMonth)}`;

/**
 * One change at a time. Without `onDone` the page stays, ready for another. It only runs while the page is still there: saving goes on after leaving it, and the
 * notice says how it ended.
 */
export function useAttempt(onDone?: () => void) {
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const attempt = async (work: () => Promise<void>) => {
    if (isBusy) return;
    setError('');
    setBusy(true);
    try {
      await work();
      if (!isHere.current) return;
      // The page is about to go away: nothing else can be pressed.
      if (onDone) onDone();
      else setBusy(false);
    } catch (failure) {
      if (!isHere.current) showNotice(errorText(failure));
      setError(errorText(failure));
      setBusy(false);
    }
  };
  return { attempt, isBusy, error };
}

export function noticeUndo(text: string, { undo }: Pick<Written, 'undo'>): void {
  showNotice(text, {
    label: 'Desfazer',
    run: async () => {
      try {
        await undo();
        return { text: 'Desfeito.', failed: false };
      } catch (error) {
        // Asking again only helps when it was the connection.
        return { text: errorText(error), failed: !(error instanceof LedgerError) };
      }
    },
  });
}
