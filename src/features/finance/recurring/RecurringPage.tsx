import { createLazyRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Section } from '../../../components/Section.tsx';
import { showNotice } from '../../../components/notice.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { paymentMethods, recurringTransactions } from '../data/finance.ts';
import { deleteRecurring, setRecurringActive } from '../data/recurringWrites.ts';
import { Waiting } from '../FormPage.tsx';
import { InvalidNotice, UNCATEGORIZED_LABEL } from '../texts.tsx';
import { History } from '../transactions/History.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { useNames } from '../transactions/names.ts';
import { recurringAmount, recurringName, useReview, whenText, type RecurringDoc } from './recurring.ts';

export const Route = createLazyRoute('/finance/recorrentes/$id')({ component: RecurringPage });

/** One recurring transaction and everything it created: confirmed, pending and skipped (RF-FIN-18). */
function RecurringPage() {
  const { id } = Route.useParams();
  const { recurring, toReview, failed } = useReview();
  const value = recurring?.find(id);
  return (
    <div className="space-y-4">
      <Link to="/finance/recorrentes" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
        <ArrowLeft aria-hidden className="size-4" />
        Recorrentes
      </Link>
      {value ? (
        <Ficha key={id} item={{ id, value }} needsReview={toReview?.has(id) ?? false} />
      ) : recurring ? (
        <p className="text-sm">Este recorrente já não existe.</p>
      ) : (
        <Waiting failed={failed} />
      )}
    </div>
  );
}

function Ficha({ item: { id, value }, needsReview }: { item: RecurringDoc; needsReview: boolean }) {
  const { template } = value;
  const navigate = Route.useNavigate();
  const online = useOnline();
  const today = useToday();
  const names = useNames();
  const { data: methods } = useLive(paymentMethods);
  const { data: created, failed } = useLive(recurringTransactions(id));
  const [isDeleting, setDeleting] = useState(false);
  const change = useAttempt();
  const removal = useAttempt(() => void navigate({ to: '/finance/recorrentes', replace: true }));
  const off = !online || change.isBusy || removal.isBusy;

  const account = names.account(template.accountId)?.name ?? '—';
  const uses = [
    template.type === 'transfer'
      ? `${account} → ${names.account(template.toAccountId)?.name ?? '—'}`
      : template.paymentMethodId === undefined
        ? account
        : (methods?.find(template.paymentMethodId)?.name ?? '—'),
    template.type !== 'transfer' && (template.categoryId === undefined ? UNCATEGORIZED_LABEL : (names.category(template.categoryId)?.name ?? '—')),
    template.thirdParty && `por conta de ${names.thirdParty(template.thirdParty.thirdPartyId)?.name ?? '—'}`,
  ];

  const setActive = (active: boolean) =>
    void change.attempt(async () => {
      await setRecurringActive(id, active);
      showNotice(active ? 'Volta a repetir.' : 'Parado: não cria mais movimentos.');
    });

  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{recurringName(value)}</h1>
        <p className="text-xl font-semibold tabular-nums">{recurringAmount(value)}</p>
        <p className="text-sm">
          Dia {value.dayOfMonth} de cada mês · {whenText(value, today)}
        </p>
        <p className="text-muted-foreground text-sm">{uses.filter(Boolean).join(' · ')}</p>
      </header>
      {needsReview && (
        <div className="bg-muted space-y-1 rounded-md p-3 text-sm">
          <p className="font-medium">Por rever</p>
          <p>Usa uma conta, um método, uma categoria ou uma pessoa que já não está disponível. Não cria movimentos até escolher outra coisa em Editar.</p>
        </div>
      )}
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {change.error || removal.error}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to="/finance/recorrentes/$id/editar" params={{ id }} className={buttonClass()}>
          Editar
        </Link>
        <Button variant="outline" disabled={off} onClick={() => setActive(!value.active)}>
          {value.active ? 'Parar' : 'Voltar a repetir'}
        </Button>
        <Button variant="outline" disabled={off} onClick={() => setDeleting(true)}>
          Apagar
        </Button>
      </div>
      <Section title="Histórico">
        {created === undefined ? (
          <Waiting failed={failed} />
        ) : (
          <>
            <InvalidNotice count={created.invalid} />
            {created.list.length === 0 && <p className="text-muted-foreground text-sm">Ainda não criou nenhum movimento.</p>}
            <History transactions={created.list} names={names} search={() => ({ recorrente: id })} />
          </>
        )}
      </Section>
      <ConfirmDialog
        open={isDeleting}
        onOpenChange={setDeleting}
        title="Apagar recorrente?"
        description="Deixa de se repetir. Os movimentos já criados ficam como estão, incluindo os pendentes."
        confirmLabel="Apagar"
        destructive
        onConfirm={() =>
          void removal.attempt(async () => {
            await deleteRecurring(id);
            showNotice('Recorrente apagado.');
          })
        }
      />
    </>
  );
}
