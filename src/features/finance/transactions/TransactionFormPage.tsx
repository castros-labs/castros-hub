import { createLazyRoute, useRouter } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { isEditable, isPending } from '../../../domain/finance/record.ts';
import { billsOf } from '../../../domain/finance/statements.ts';
import { oneTransaction } from '../data/finance.ts';
import { versionOf } from '../data/ledgerWrites.ts';
import { SaveRule, type Learnable } from '../rules/SaveRule.tsx';
import { TYPE_LABELS } from '../texts.tsx';
import { isVariable, useLedger, type Ledger } from './ledger.ts';
import { TransactionForm, type Start } from './TransactionForm.tsx';

export const NewRoute = createLazyRoute('/finance/movimentos/novo')({ component: NewTransactionPage });
export const EditRoute = createLazyRoute('/finance/movimentos/$id/editar')({ component: EditTransactionPage });

/** Back to where the form was opened from; its own address may be the first one of the tab. */
function useLeave(): () => void {
  const router = useRouter();
  return () => {
    if (router.history.canGoBack()) router.history.back();
    else void router.navigate({ to: '/finance/movimentos', replace: true });
  };
}

const CARD_PAYMENT = 'Pagamento de cartão';

/** "Pagar cartão": a transfer to the card, with the oldest debt (RF-FIN-30). */
function payment(ledger: Ledger, cardId: string | undefined, today: string): Start {
  const card = ledger.accounts.find(cardId)?.creditCard;
  if (cardId === undefined || !card) return {};
  const oldest = billsOf(cardId, card.paymentDay, ledger.statements.list, today).find(({ due }) => due > 0);
  return {
    type: 'transfer',
    toAccountId: cardId,
    accountId: card.paymentAccountId,
    description: CARD_PAYMENT,
    amountCents: oldest?.due,
  };
}

/** Quick add (RF-FIN-09): amount, merchant, Guardar. */
function NewTransactionPage() {
  const { cartao } = NewRoute.useSearch();
  const today = useToday();
  const { ledger, failed } = useLedger();
  const leave = useLeave();
  const [learnable, setLearnable] = useState<Learnable>();
  if (learnable) return <Question tx={learnable} ledger={ledger} onLeave={leave} />;
  return (
    <Page title={cartao === undefined ? 'Novo movimento' : 'Pagar cartão'}>
      {ledger ? (
        <TransactionForm key={cartao} ledger={ledger} start={payment(ledger, cartao, today)} onLeave={leave} onLearn={setLearnable} />
      ) : (
        <Waiting failed={failed} />
      )}
    </Page>
  );
}

/** Edits a transaction (RF-FIN-19), or confirms a pending one with other values (RF-FIN-18). */
function EditTransactionPage() {
  const { id } = EditRoute.useParams();
  return <Edit key={id} id={id} />;
}

function Edit({ id }: { id: string }) {
  const { data: live, failed: noTransaction } = useLive(oneTransaction(id));
  const { ledger, failed } = useLedger();
  const leave = useLeave();
  // The form keeps the version it started with, and says when there is another one.
  const [shown, setShown] = useState<FinanceTransaction>();
  if (!shown && live) setShown(live);
  const [learnable, setLearnable] = useState<Learnable>();
  if (learnable) return <Question tx={learnable} ledger={ledger} onLeave={leave} />;

  if (!shown || !ledger) {
    const isMissing = live === null || noTransaction;
    return (
      <Page title="Movimento">{isMissing ? <p className="text-sm">Este movimento já não existe.</p> : <Waiting failed={failed} />}</Page>
    );
  }
  const pending = isPending(shown);
  if (!pending && !isEditable(shown)) {
    return (
      <Page title="Movimento">
        <p className="text-sm">Este movimento não se altera aqui.</p>
      </Page>
    );
  }
  const variable = pending && isVariable(shown, ledger.recurring);
  // Of a variable one, the last amount: this month may have been created before it.
  const last = variable ? ledger.recurring.find(shown.recurringId)?.template.amountCents : undefined;
  return (
    <Page title={pending ? 'Por confirmar' : TYPE_LABELS[shown.type]}>
      <TransactionForm
        key={versionOf(shown)}
        ledger={ledger}
        initial={{ id, value: shown }}
        start={{ ...(last !== undefined && { amountCents: last }), changesAmount: variable }}
        live={live}
        onReload={() => live && setShown(live)}
        onLeave={leave}
        onLearn={setLearnable}
      />
    </Page>
  );
}

const Question = ({ tx, ledger, onLeave }: { tx: Learnable; ledger: Ledger | undefined; onLeave: () => void }) => (
  <SaveRule tx={tx} categoryName={ledger?.categories.find(tx.categoryId)?.name ?? '—'} onLeave={onLeave} />
);

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

const Waiting = ({ failed }: { failed: boolean }) => (
  <p className="text-muted-foreground text-sm">
    {failed ? 'Não foi possível ler os dados. Verifique a ligação e volte a abrir a página.' : 'A carregar…'}
  </p>
);
