import { createLazyRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceAccount, FinancePaymentMethod, FinancePaymentMethodKind } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { allowsKind, allowsRoundUp, defaultKind } from '../../../domain/finance/setup.ts';
import type { Doc, Docs } from '../../../core/firebase/documents.ts';
import { accounts, paymentMethods, settings } from '../data/finance.ts';
import { newId } from '../data/server.ts';
import { deleteMethod, saveMethod, setMethodArchived } from '../data/setupWrites.ts';
import { EditForm } from '../../../core/EditForm.tsx';
import { Check, control, Field, REQUIRED, Select, TextField } from '../../../components/fields.tsx';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { METHOD_LABELS } from '../texts.tsx';
import { useAttempt } from '../transactions/ledger.ts';

export const NewRoute = createLazyRoute('/finance/metodos/novo')({ component: NewMethodPage });
export const EditRoute = createLazyRoute('/finance/metodos/$id')({ component: EditMethodPage });

const KINDS = Object.keys(METHOD_LABELS) as FinancePaymentMethodKind[];

function useSetup() {
  const live = { accounts: useLive(accounts), methods: useLive(paymentMethods), main: useLive(settings) };
  const failed = Object.values(live).some((store) => store.failed);
  const { accounts: a, methods, main } = live;
  // Which one is the default decides how a new one starts.
  const data = a.data && methods.data && main.data !== undefined ? { accounts: a.data, methods: methods.data, defaultId: main.data?.defaultPaymentMethodId } : undefined;
  return { data, failed };
}

function NewMethodPage() {
  const { data, failed } = useSetup();
  const hasAccounts = data?.accounts.list.some(({ value }) => !value.archived);
  return (
    <FormPage title="Novo método">
      {!data ? (
        <Waiting failed={failed} />
      ) : hasAccounts ? (
        <MethodForm accounts={data.accounts} defaultId={data.defaultId} />
      ) : (
        <p className="text-sm">
          Um método debita uma conta.{' '}
          <Link to="/finance/contas/nova" className="underline underline-offset-4">
            Crie primeiro uma conta
          </Link>
          .
        </p>
      )}
    </FormPage>
  );
}

function EditMethodPage() {
  const { id } = EditRoute.useParams();
  return <Edit key={id} id={id} />;
}

function Edit({ id }: { id: string }) {
  const { data, failed } = useSetup();
  // The form keeps what it started with: only what is changed against it is written.
  const [shown, setShown] = useState<FinancePaymentMethod>();
  const live = data?.methods.find(id);
  if (!shown && live) setShown(live);
  return (
    <FormPage title="Editar método">
      {data && shown ? (
        <>
          {live?.archived && <p className="text-muted-foreground text-sm">Arquivado: não aparece ao registar movimentos.</p>}
          <MethodForm accounts={data.accounts} defaultId={data.defaultId} before={{ id, value: shown }} />
          {live && <Actions id={id} method={live} />}
        </>
      ) : data ? (
        <p className="text-sm">Este método já não existe.</p>
      ) : (
        <Waiting failed={failed} />
      )}
    </FormPage>
  );
}

/** RF-FIN-05, and its Round Up (RF-FIN-35). */
function MethodForm({ accounts: all, defaultId, before }: { accounts: Docs<FinanceAccount>; defaultId: string | undefined; before?: Doc<FinancePaymentMethod> }) {
  const leave = useLeave('/finance/metodos');
  const { attempt, isBusy, error } = useAttempt(leave);
  const [id] = useState(() => before?.id ?? newId());
  const was = before?.value;
  const [wasDefault] = useState(before !== undefined && before.id === defaultId);
  const [name, setName] = useState(was?.name ?? '');
  const [accountId, setAccountId] = useState(was?.accountId ?? '');
  const [kind, setKind] = useState<FinancePaymentMethodKind>(was?.kind ?? 'debitCard');
  const [roundUp, setRoundUp] = useState(was?.roundUp?.enabled ?? false);
  // The first method is the one that comes chosen.
  const [makeDefault, setMakeDefault] = useState(wasDefault || (defaultId === undefined && !was?.archived));
  const [attempts, setAttempts] = useState(0);

  const type = all.find(accountId)?.type;
  const canRoundUp = type !== undefined && allowsRoundUp(type);
  const options = all.list.filter((each) => !each.value.archived || each.id === accountId);
  const errors = {
    name: name.trim() === '' ? REQUIRED : undefined,
    account: type === undefined ? 'Escolha a conta.' : undefined,
    kind: type !== undefined && !allowsKind(kind, type) ? 'Só com uma conta de cartão de crédito.' : undefined,
  };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};

  const chooseAccount = (chosen: string) => {
    setAccountId(chosen);
    const next = all.find(chosen)?.type;
    if (next === undefined) return;
    if (!before || !allowsKind(kind, next)) setKind(defaultKind(next));
    if (!allowsRoundUp(next)) setRoundUp(false);
  };

  const submit = () => {
    setAttempts((count) => count + 1);
    if (Object.values(errors).some(Boolean)) return;
    void attempt(async () => {
      await saveMethod(id, { name: name.trim(), accountId, kind, roundUp }, makeDefault && !wasDefault, was);
      showNotice('Guardado');
    });
  };

  return (
    <EditForm attempts={attempts} error={error} isBusy={isBusy} onSubmit={submit} onCancel={leave}>
      <TextField label="Nome" value={name} error={shown.name} autoFocus={!before} onChange={setName} />
      <Field label="Conta debitada" error={shown.account}>
        {(aria) => <Select {...aria} value={accountId} options={options} onChange={chooseAccount} />}
      </Field>
      <Field label="Tipo" error={shown.kind}>
        {(aria) => (
          <select {...aria} value={kind} onChange={(e) => setKind(e.target.value as FinancePaymentMethodKind)} className={control}>
            {KINDS.map((each) => (
              <option key={each} value={each}>
                {METHOD_LABELS[each]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Check
        label="Round Up"
        hint={
          type === undefined || canRoundUp
            ? 'Arredonda cada despesa ao euro seguinte e soma a diferença ao investido.'
            : 'Só com contas à ordem ou de corretora.'
        }
        checked={roundUp}
        disabled={!canRoundUp}
        onChange={setRoundUp}
      />
      <Check
        label="Método predefinido"
        hint={wasDefault ? 'Para mudar, marque outro método como predefinido.' : 'Já vem escolhido ao registar uma despesa.'}
        checked={makeDefault}
        disabled={wasDefault || was?.archived === true}
        onChange={setMakeDefault}
      />
    </EditForm>
  );
}

function Actions({ id, method: { name, archived } }: { id: string; method: FinancePaymentMethod }) {
  const online = useOnline();
  const leave = useLeave('/finance/metodos');
  const { attempt, isBusy, error } = useAttempt(leave);
  const [isDeleting, setDeleting] = useState(false);
  const off = !online || isBusy;
  return (
    <div className="space-y-2 border-t pt-4">
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={off}
          onClick={() =>
            void attempt(async () => {
              await setMethodArchived(id, !archived);
              showNotice(archived ? 'De volta à lista.' : 'Método arquivado.');
            })
          }
        >
          {archived ? 'Desarquivar' : 'Arquivar'}
        </Button>
        <Button variant="outline" disabled={off} onClick={() => setDeleting(true)}>
          Apagar
        </Button>
      </div>
      <ConfirmDialog
        open={isDeleting}
        onOpenChange={setDeleting}
        title="Apagar método?"
        description={`«${name}» é apagado de vez. Só é possível se nunca tiver sido usado.`}
        confirmLabel="Apagar"
        destructive
        onConfirm={() =>
          void attempt(async () => {
            await deleteMethod(id);
            showNotice('Método apagado.');
          })
        }
      />
    </div>
  );
}
