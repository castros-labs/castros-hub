import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { isEditable, isPending, isRecordable } from '../../../domain/finance/record.ts';
import { billsOf } from '../../../domain/finance/statements.ts';
import { oneTransaction } from '../data/finance.ts';
import { versionOf } from '../data/ledgerWrites.ts';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { SaveRule, type Learnable } from '../rules/SaveRule.tsx';
import { TYPE_LABELS } from '../texts.tsx';
import { SettlementForm } from '../third-parties/SettlementForm.tsx';
import { isVariable, useLedger, type Ledger } from './ledger.ts';
import { CARD_PAYMENT, type Start } from './formFields.ts';
import { TransactionForm } from './TransactionForm.tsx';

export const NewRoute = createLazyRoute('/finance/movimentos/novo')({ component: NewTransactionPage });
export const EditRoute = createLazyRoute('/finance/movimentos/$id/editar')({ component: EditTransactionPage });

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
  const leave = useLeave('/finance/movimentos');
  const [learnable, setLearnable] = useState<Learnable>();
  if (learnable) return <Question tx={learnable} ledger={ledger} onLeave={leave} />;
  return (
    <FormPage title={cartao === undefined ? 'Novo movimento' : 'Pagar cartão'}>
      {ledger ? (
        <TransactionForm key={cartao} ledger={ledger} start={payment(ledger, cartao, today)} onLeave={leave} onLearn={setLearnable} />
      ) : (
        <Waiting failed={failed} />
      )}
    </FormPage>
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
  const leave = useLeave('/finance/movimentos');
  // The form keeps the version it started with, and says when there is another one.
  const [shown, setShown] = useState<FinanceTransaction>();
  if (!shown && live) setShown(live);
  const [learnable, setLearnable] = useState<Learnable>();
  if (learnable) return <Question tx={learnable} ledger={ledger} onLeave={leave} />;

  if (!shown || !ledger) {
    const isMissing = live === null || noTransaction;
    return (
      <FormPage title="Movimento">{isMissing ? <p className="text-sm">Este movimento já não existe.</p> : <Waiting failed={failed} />}</FormPage>
    );
  }
  const pending = isPending(shown);
  const personId = shown.thirdParty?.thirdPartyId;
  const person = ledger.people.find(personId);
  if (shown.type === 'settlement' && isEditable(shown) && personId !== undefined && person) {
    return (
      <FormPage title={shown.description}>
        <SettlementForm
          key={versionOf(shown)}
          ledger={ledger}
          personId={personId}
          person={person}
          initial={{ id, value: shown }}
          live={live}
          onReload={() => live && setShown(live)}
          onLeave={leave}
        />
      </FormPage>
    );
  }
  if (!pending && (!isEditable(shown) || !isRecordable(shown.type))) {
    return (
      <FormPage title="Movimento">
        <p className="text-sm">Este movimento não se altera aqui.</p>
      </FormPage>
    );
  }
  const variable = pending && isVariable(shown, ledger.recurring);
  // Of a variable one, the last amount: this month may have been created before it.
  const last = variable ? ledger.recurring.find(shown.recurringId)?.template.amountCents : undefined;
  return (
    <FormPage title={pending ? 'Por confirmar' : TYPE_LABELS[shown.type]}>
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
    </FormPage>
  );
}

const Question = ({ tx, ledger, onLeave }: { tx: Learnable; ledger: Ledger | undefined; onLeave: () => void }) => (
  <SaveRule tx={tx} categoryName={ledger?.categories.find(tx.categoryId)?.name ?? '—'} onLeave={onLeave} />
);
