import { createLazyRoute, Link } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { showNotice } from '../../../components/notice.tsx';
import { Section } from '../../../components/Section.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import type { FinanceAccount } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { holdsBuffer } from '../../../domain/finance/setup.ts';
import { monthOf } from '../../../domain/shared/dates.ts';
import { BackLink } from '../BackLink.tsx';
import { accounts, paymentMethods } from '../data/finance.ts';
import { deleteAccount, setAccountArchived } from '../data/setupWrites.ts';
import { Waiting } from '../FormPage.tsx';
import { transactionsHref } from '../search.ts';
import { METHOD_LABELS } from '../texts.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { accountDetail, Dot } from './AccountRow.tsx';
import { CardBills, CardUsage } from './CardDetails.tsx';

export const Route = createLazyRoute('/finance/contas/$id')({ component: AccountPage });

function AccountPage() {
  const { id } = Route.useParams();
  const { data: all, failed } = useLive(accounts);
  const account = all?.find(id);
  return (
    <div className="space-y-4">
      <BackLink href="/finance/contas">Contas e cartões</BackLink>
      {account ? <Ficha key={id} id={id} account={account} /> : all ? <p className="text-sm">Esta conta já não existe.</p> : <Waiting failed={failed} />}
    </div>
  );
}

/** An account or a card: balance, terms, statements and the methods that use it (RF-FIN-02…05, 28…31). */
function Ficha({ id, account }: { id: string; account: FinanceAccount }) {
  const navigate = Route.useNavigate();
  const online = useOnline();
  const today = useToday();
  const { data: all } = useLive(accounts);
  const { data: methods } = useLive(paymentMethods);
  const [asks, setAsks] = useState<'archive' | 'delete'>();
  const change = useAttempt();
  const removal = useAttempt(() => void navigate({ to: '/finance/contas', replace: true }));
  const off = !online || change.isBusy || removal.isBusy;
  const { name, type, archived, balanceCents, creditCard: card } = account;
  const using = methods?.list.filter(({ value }) => value.accountId === id) ?? [];
  const what = card ? 'cartão' : 'conta';

  const archive = () =>
    void change.attempt(async () => {
      await setAccountArchived(id, !archived);
      showNotice(archived ? 'De volta à lista.' : card ? 'Cartão arquivado.' : 'Conta arquivada.');
    });

  return (
    <>
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          {account.color && <Dot color={account.color} />}
          <span className="min-w-0 break-words">{name}</span>
        </h1>
        <p className="text-muted-foreground text-sm">{accountDetail(account)}</p>
        {card ? <CardUsage account={account} card={card} /> : <p className="text-xl font-semibold tabular-nums">{formatCents(balanceCents)}</p>}
        {archived && <p className="text-muted-foreground text-sm">{card ? 'Arquivado' : 'Arquivada'}: não aparece ao registar movimentos.</p>}
      </header>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {change.error || removal.error}
      </p>
      <div className="flex flex-wrap gap-2">
        {card && balanceCents < 0 && !archived && (
          <Link to="/finance/movimentos/novo" search={{ cartao: id }} className={buttonClass()}>
            Pagar cartão
          </Link>
        )}
        <HrefLink href={transactionsHref({ mes: monthOf(today), conta: id })} className={buttonClass({ variant: 'outline' })}>
          Movimentos
        </HrefLink>
        <Link to="/finance/contas/$id/editar" params={{ id }} className={buttonClass({ variant: 'outline' })}>
          Editar
        </Link>
        <Button variant="outline" disabled={off} onClick={() => (archived || balanceCents === 0 ? archive() : setAsks('archive'))}>
          {archived ? 'Desarquivar' : 'Arquivar'}
        </Button>
        <Button variant="outline" disabled={off} onClick={() => setAsks('delete')}>
          Apagar
        </Button>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {card && (
          <Section title="Extratos">
            <CardBills id={id} card={card} today={today} />
          </Section>
        )}
        <Section title="Dados">
          <dl className="divide-y text-sm">
            <Line label={card ? 'Dívida na abertura' : 'Saldo de abertura'}>{formatCents(card ? 0 - account.openingBalanceCents : account.openingBalanceCents)}</Line>
            <Line label="Data de abertura">{formatDate(account.openingDate)}</Line>
            {card && (
              <>
                <Line label="Limite">{formatCents(card.limitCents)}</Line>
                <Line label="Fecha ao dia">{card.closingDay}</Line>
                <Line label="Paga-se ao dia">{card.paymentDay}</Line>
                <Line label="Conta que paga">{all?.find(card.paymentAccountId)?.name ?? 'Nenhuma'}</Line>
              </>
            )}
            {holdsBuffer(type) && (
              <Line label="Buffer">{account.operationalBufferCents === undefined ? 'Sem buffer' : formatCents(account.operationalBufferCents)}</Line>
            )}
            <Line label="Conta para o património">{account.includeInNetWorth ? 'Sim' : 'Não'}</Line>
          </dl>
        </Section>
        <Section title="Métodos de pagamento">
          {using.length === 0 && <p className="text-muted-foreground text-sm">Nenhum método usa {card ? 'este cartão' : 'esta conta'}.</p>}
          <ul className="divide-y text-sm">
            {using.map(({ id: methodId, value }) => (
              <li key={methodId}>
                <Link
                  to="/finance/metodos/$id"
                  params={{ id: methodId }}
                  className="hover:bg-accent focus-visible:ring-ring/50 -mx-2 flex justify-between gap-4 rounded-md px-2 py-2 outline-none focus-visible:ring-[3px]"
                >
                  <span className="min-w-0 break-words">{value.name}</span>
                  <span className="text-muted-foreground">
                    {METHOD_LABELS[value.kind]}
                    {value.archived && ' · arquivado'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      </div>
      <ConfirmDialog
        open={asks === 'archive'}
        onOpenChange={(open) => setAsks(open ? 'archive' : undefined)}
        title={`Arquivar ${what} com saldo?`}
        description={`«${name}» ainda tem ${formatCents(balanceCents)}. Deixa de aparecer nas escolhas, mas o histórico mantém-se.`}
        confirmLabel="Arquivar"
        onConfirm={archive}
      />
      <ConfirmDialog
        open={asks === 'delete'}
        onOpenChange={(open) => setAsks(open ? 'delete' : undefined)}
        title={`Apagar ${what}?`}
        description={`«${name}» deixa de existir, de vez. Só é possível se nunca tiver tido movimentos nem métodos de pagamento.`}
        confirmLabel="Apagar"
        destructive
        onConfirm={() =>
          void removal.attempt(async () => {
            await deleteAccount(id);
            showNotice(card ? 'Cartão apagado.' : 'Conta apagada.');
          })
        }
      />
    </>
  );
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4 py-2">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="text-right font-medium break-words tabular-nums">{children}</dd>
  </div>
);
