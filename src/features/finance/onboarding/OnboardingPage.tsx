import { createLazyRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { cn } from '../../../components/cn.ts';
import { showNotice } from '../../../components/notice.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import type { FinanceAccount } from '../../../contracts/index.ts';
import { euroInput, formatCents } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { INITIAL_CATEGORIES } from '../../../domain/finance/seed.ts';
import { DEFAULT_BUFFER, holdsBuffer } from '../../../domain/finance/setup.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { AccountRow } from '../accounts/AccountRow.tsx';
import { SettingsLink } from '../BackLink.tsx';
import type { Doc } from '../../../core/firebase/documents.ts';
import { accounts, categories, paymentMethods, settings } from '../data/finance.ts';
import { completeSetup, createInitialCategories, saveBuffer } from '../data/setupWrites.ts';
import { AmountField, BAD_AMOUNT } from '../../../components/fields.tsx';
import { Waiting } from '../FormPage.tsx';
import { MethodRow } from '../methods/MethodRow.tsx';
import { counted, InvalidNotice } from '../texts.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { forgetStep, lastStep, rememberStep } from './step.ts';

export const Route = createLazyRoute('/finance/configuracao')({ component: OnboardingPage });

const isCard = ({ value }: Doc<FinanceAccount>) => value.type === 'creditCard';

/** The same steps as the app (lib/features/onboarding/onboarding_page.dart). */
const STEPS: readonly { title: string; help: string; body: () => ReactNode }[] = [
  {
    title: 'Contas',
    help: 'Onde tem dinheiro: carteira, bancos, corretoras, poupanças. Indique o saldo de hoje.',
    body: () => <AccountsStep cards={false} />,
  },
  { title: 'Cartões de crédito', help: 'Só os de crédito. Os de débito são métodos de pagamento.', body: () => <AccountsStep cards /> },
  { title: 'Métodos de pagamento', help: 'Como paga, e que conta cada um debita. Um deles fica predefinido.', body: () => <MethodsStep /> },
  { title: 'Categorias', help: 'As 23 categorias iniciais. Pode mudar-lhes o nome, arquivar e criar outras.', body: () => <CategoriesStep /> },
  { title: 'Buffers', help: 'O valor que quer manter sempre em cada conta. Conta para a Calculadora.', body: () => <BuffersStep /> },
];

/** Setup wizard (RF-FIN-01). It can be left at any point: what was done is saved already. */
function OnboardingPage() {
  const navigate = Route.useNavigate();
  const online = useOnline();
  const [step, setStep] = useState(() => Math.min(Math.max(Math.trunc(lastStep()), 0), STEPS.length - 1));
  const { attempt, isBusy, error } = useAttempt(() => void navigate({ to: '/finance' }));
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const hasData = useHasData(step);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  // The page is the same: the title says that the step is another one.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const go = (next: number) => {
    moved.current = true;
    rememberStep(next);
    setStep(next);
  };
  const finish = () =>
    void attempt(async () => {
      await completeSetup();
      forgetStep();
      showNotice('Configuração concluída. Pode mudar tudo em Contas e em Definições.');
    });

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <SettingsLink />
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Configuração inicial</h1>
        <div aria-hidden className="flex gap-1">
          {STEPS.map(({ title }, index) => (
            <span key={title} className={cn('h-1.5 flex-1 rounded-full', index <= step ? 'bg-primary' : 'bg-border')} />
          ))}
        </div>
        <p className="text-muted-foreground text-sm">
          Passo {step + 1} de {STEPS.length}
        </p>
        <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">
          {current?.title}
        </h2>
        <p className="text-sm">{current?.help}</p>
      </header>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      {current?.body()}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
        {step > 0 ? (
          <Button variant="ghost" onClick={() => go(step - 1)}>
            Anterior
          </Button>
        ) : (
          <span />
        )}
        {isLast ? (
          <Button disabled={!online || isBusy} onClick={finish}>
            {isBusy ? 'A guardar…' : 'Concluir'}
          </Button>
        ) : (
          <Button onClick={() => go(step + 1)}>{hasData ? 'Continuar' : 'Saltar'}</Button>
        )}
      </div>
    </div>
  );
}

/** Whether there is anything in the step already. */
function useHasData(step: number): boolean {
  const all = useLive(accounts).data?.list ?? [];
  const methods = useLive(paymentMethods).data?.list ?? [];
  const known = useLive(categories).data?.list ?? [];
  return [all.some((each) => !isCard(each)), all.some(isCard), methods.length > 0, known.length > 0][step] ?? true;
}

const Rows = ({ children }: { children: ReactNode }) => <ul className="bg-card divide-y rounded-lg border empty:hidden">{children}</ul>;

function AccountsStep({ cards }: { cards: boolean }) {
  const { data: all, failed } = useLive(accounts);
  if (!all) return <Waiting failed={failed} />;
  return (
    <>
      <InvalidNotice count={all.invalid} />
      <Rows>
        {all.list
          .filter((each) => isCard(each) === cards && !each.value.archived)
          .map((each) => (
            <li key={each.id} className="flex">
              <AccountRow account={each} amount={formatCents(each.value.balanceCents)} opensForm />
            </li>
          ))}
      </Rows>
      <Link to="/finance/contas/nova" search={{ tipo: cards ? 'cartao' : undefined }} className={buttonClass({ variant: 'outline' })}>
        <Plus aria-hidden />
        {cards ? 'Adicionar cartão' : 'Adicionar conta'}
      </Link>
    </>
  );
}

function MethodsStep() {
  const { data: methods, failed } = useLive(paymentMethods);
  const { data: all } = useLive(accounts);
  const { data: main } = useLive(settings);
  if (!methods) return <Waiting failed={failed} />;
  return (
    <>
      <InvalidNotice count={methods.invalid} />
      <Rows>
        {methods.list
          .filter(({ value }) => !value.archived)
          .map((method) => (
            <li key={method.id} className="flex">
              <MethodRow method={method} accounts={all} isDefault={method.id === main?.defaultPaymentMethodId} />
            </li>
          ))}
      </Rows>
      {all?.list.some(({ value }) => !value.archived) ? (
        <Link to="/finance/metodos/novo" className={buttonClass({ variant: 'outline' })}>
          <Plus aria-hidden />
          Adicionar método
        </Link>
      ) : (
        <p className="text-sm">Crie primeiro uma conta.</p>
      )}
    </>
  );
}

function CategoriesStep() {
  const online = useOnline();
  const { data: all, failed } = useLive(categories);
  const { attempt, isBusy, error } = useAttempt();
  if (!all) return <Waiting failed={failed} />;
  const missing = [...INITIAL_CATEGORIES.keys()].filter((id) => !all.find(id)).length;
  return (
    <>
      <InvalidNotice count={all.invalid} />
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <p role="status" className="text-sm empty:hidden">
        {missing === 0 && `${counted(all.list.length, 'categoria criada', 'categorias criadas')}.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {missing > 0 && (
          <Button
            disabled={!online || isBusy}
            onClick={() =>
              void attempt(async () => {
                await createInitialCategories();
              })
            }
          >
            {isBusy ? 'A criar…' : missing === INITIAL_CATEGORIES.size ? `Criar as ${missing} categorias` : `Criar as que faltam (${missing})`}
          </Button>
        )}
        {all.list.length > 0 && (
          <Link to="/finance/categorias" className={buttonClass({ variant: 'outline' })}>
            Rever categorias
          </Link>
        )}
        {missing === 0 && (
          <Link to="/finance/regras/iniciais" className={buttonClass({ variant: 'outline' })}>
            Regras iniciais (opcional)
          </Link>
        )}
      </div>
    </>
  );
}

function BuffersStep() {
  const { data: all, failed } = useLive(accounts);
  if (!all) return <Waiting failed={failed} />;
  const eligible = all.list.filter(({ value }) => holdsBuffer(value.type) && !value.archived);
  if (eligible.length === 0) return <p className="text-sm">Não há contas à ordem, de corretora ou numerário.</p>;
  return (
    <Rows>
      {eligible.map(({ id, value }) => (
        // What is saved here or on another device starts the field again.
        <li key={`${id}/${value.operationalBufferCents ?? ''}`} className="p-4">
          <BufferForm id={id} account={value} />
        </li>
      ))}
    </Rows>
  );
}

function BufferForm({ id, account: { name, operationalBufferCents: stored } }: { id: string; account: FinanceAccount }) {
  const online = useOnline();
  const { attempt, isBusy, error } = useAttempt();
  const [text, setText] = useState(stored === undefined ? '' : euroInput(stored));
  const [isTried, setTried] = useState(false);
  const cents = text.trim() === '' ? undefined : parseEuros(text);
  const isWrong = text.trim() !== '' && cents === undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (isWrong || cents === stored || !online) return;
    void attempt(async () => {
      await saveBuffer(id, cents);
      showNotice('Guardado');
    });
  };
  return (
    <form onSubmit={submit} noValidate className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <AmountField
          label={name}
          value={text}
          error={isTried && isWrong ? BAD_AMOUNT : error || undefined}
          hint={stored === undefined ? `Sem buffer. Sugestão: ${formatCents(DEFAULT_BUFFER)}` : 'Deixe vazio para não ter buffer.'}
          onChange={setText}
        />
      </div>
      <Button type="submit" variant="outline" className="mb-6 h-12" disabled={!online || isBusy || (!isWrong && cents === stored)} aria-label={`Guardar o buffer de ${name}`}>
        Guardar
      </Button>
    </form>
  );
}
