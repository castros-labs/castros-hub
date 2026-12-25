import { createLazyRoute, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Section } from '../../../components/Section.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import type { FinanceThirdParty } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { thirdParties, thirdPartyTransactions } from '../data/finance.ts';
import { deletePerson, setPersonArchived } from '../data/thirdPartyWrites.ts';
import { Waiting } from '../FormPage.tsx';
import { InvalidNotice, thirdPartyBalance } from '../texts.tsx';
import { History } from '../transactions/History.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { useNames } from '../transactions/names.ts';

export const Route = createLazyRoute('/finance/terceiros/$id')({ component: ThirdPartyPage });

/** Balance and history with one person, and "Registar acerto" (RF-FIN-16, 17). */
function ThirdPartyPage() {
  const { id } = Route.useParams();
  const { data: people, failed } = useLive(thirdParties);
  const person = people?.find(id);
  return (
    <div className="space-y-4">
      <Link to="/finance/terceiros" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
        <ArrowLeft aria-hidden className="size-4" />
        Terceiros
      </Link>
      {person ? <Ficha key={id} id={id} person={person} /> : people ? <p className="text-sm">Esta pessoa já não existe.</p> : <Waiting failed={failed} />}
    </div>
  );
}

function Ficha({ id, person }: { id: string; person: FinanceThirdParty }) {
  const navigate = Route.useNavigate();
  const online = useOnline();
  const names = useNames();
  const { data: transactions, failed } = useLive(thirdPartyTransactions(id));
  const [isDeleting, setDeleting] = useState(false);
  const change = useAttempt();
  const removal = useAttempt(() => void navigate({ to: '/finance/terceiros', replace: true }));
  const off = !online || change.isBusy || removal.isBusy;
  const { archived, balanceCents, openingBalanceCents: opening } = person;

  const archive = () =>
    void change.attempt(async () => {
      await setPersonArchived(id, !archived);
      showNotice(archived ? 'De volta à lista.' : 'Pessoa arquivada.');
    });

  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{person.name}</h1>
        <p className="text-xl font-semibold tabular-nums">{thirdPartyBalance(balanceCents)}</p>
        {archived && <p className="text-muted-foreground text-sm">Arquivada: não aparece ao registar movimentos.</p>}
      </header>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {change.error || removal.error}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to="/finance/terceiros/$id/acerto" params={{ id }} className={buttonClass()}>
          Registar acerto
        </Link>
        <Link to="/finance/terceiros/$id/editar" params={{ id }} className={buttonClass({ variant: 'outline' })}>
          Editar
        </Link>
        <Button variant="outline" disabled={off} onClick={archive}>
          {archived ? 'Desarquivar' : 'Arquivar'}
        </Button>
        <Button variant="outline" disabled={off} onClick={() => setDeleting(true)}>
          Apagar
        </Button>
      </div>
      <Section title="Histórico">
        {transactions === undefined ? (
          <Waiting failed={failed} />
        ) : (
          <>
            <InvalidNotice count={transactions.invalid} />
            {transactions.list.length === 0 && opening === 0 && (
              <p className="text-muted-foreground text-sm">Ainda não há movimentos com esta pessoa.</p>
            )}
            <History transactions={transactions.list} names={names} search={() => ({ pessoa: id })} />
            {opening !== 0 && (
              <p className="flex justify-between gap-4 text-sm">
                Saldo inicial
                <span className="font-medium tabular-nums">{thirdPartyBalance(opening)}</span>
              </p>
            )}
          </>
        )}
      </Section>
      <ConfirmDialog
        open={isDeleting}
        onOpenChange={setDeleting}
        title="Apagar pessoa?"
        description={`«${person.name}» é apagada de vez. Só é possível se nunca tiver tido movimentos.`}
        confirmLabel="Apagar"
        destructive
        onConfirm={() =>
          void removal.attempt(async () => {
            await deletePerson(id);
            showNotice('Pessoa apagada.');
          })
        }
      />
    </>
  );
}
