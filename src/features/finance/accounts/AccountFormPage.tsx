import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import type { FinanceAccount, FinanceAccountType } from '../../../contracts/index.ts';
import { euroInput } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { DEFAULT_CLOSING_DAY, DEFAULT_PAYMENT_DAY, holdsBuffer, type AccountDraft } from '../../../domain/finance/setup.ts';
import { parseEuros, parseSignedEuros } from '../../../domain/shared/money.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { accounts } from '../data/finance.ts';
import { newId } from '../data/server.ts';
import { saveAccount } from '../data/setupWrites.ts';
import { EditForm } from '../../../core/EditForm.tsx';
import { AmountField, BAD_AMOUNT, Check, control, Field, REQUIRED, Select, TextField, type Aria } from '../../../components/fields.tsx';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { ACCOUNT_LABELS } from '../texts.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { ColorField } from './ColorField.tsx';

export const NewRoute = createLazyRoute('/finance/contas/nova')({ component: NewAccountPage });
export const EditRoute = createLazyRoute('/finance/contas/$id/editar')({ component: EditAccountPage });

const TYPES = (Object.keys(ACCOUNT_LABELS) as FinanceAccountType[]).filter((type) => type !== 'creditCard');

function NewAccountPage() {
  const { tipo } = NewRoute.useSearch();
  const { data: all, failed } = useLive(accounts);
  const isCard = tipo === 'cartao';
  return <FormPage title={isCard ? 'Novo cartão' : 'Nova conta'}>{all ? <AccountForm key={tipo} all={all} isCard={isCard} /> : <Waiting failed={failed} />}</FormPage>;
}

function EditAccountPage() {
  const { id } = EditRoute.useParams();
  return <Edit key={id} id={id} />;
}

function Edit({ id }: { id: string }) {
  const { data: all, failed } = useLive(accounts);
  // The form keeps what it started with: only what is changed against it is written.
  const [shown, setShown] = useState<FinanceAccount>();
  const live = all?.find(id);
  if (!shown && live) setShown(live);
  const isCard = shown?.type === 'creditCard';
  return (
    <FormPage title={isCard ? 'Editar cartão' : 'Editar conta'}>
      {all && shown ? <AccountForm all={all} isCard={isCard} before={{ id, value: shown }} /> : all ? <p className="text-sm">Esta conta já não existe.</p> : <Waiting failed={failed} />}
    </FormPage>
  );
}

/** RF-FIN-02, 03, 28. The debt of a card is typed as a positive amount. */
function AccountForm({ all, isCard, before }: { all: Docs<FinanceAccount>; isCard: boolean; before?: { id: string; value: FinanceAccount } }) {
  const today = useToday();
  const leave = useLeave('/finance/contas');
  const { attempt, isBusy, error } = useAttempt(leave);
  const [id] = useState(() => before?.id ?? newId());
  const was = before?.value;
  const card = was?.creditCard;

  const [name, setName] = useState(was?.name ?? '');
  const [type, setType] = useState<FinanceAccountType>(was?.type ?? (isCard ? 'creditCard' : 'checking'));
  const [institution, setInstitution] = useState(was?.institution ?? '');
  const [opening, setOpening] = useState(was ? euroInput(isCard ? 0 - was.openingBalanceCents : was.openingBalanceCents) : '');
  const [date, setDate] = useState(was?.openingDate ?? today);
  const [limit, setLimit] = useState(card ? euroInput(card.limitCents) : '');
  const [closingDay, setClosingDay] = useState(card?.closingDay ?? DEFAULT_CLOSING_DAY);
  const [paymentDay, setPaymentDay] = useState(card?.paymentDay ?? DEFAULT_PAYMENT_DAY);
  const [payerId, setPayerId] = useState(card?.paymentAccountId ?? '');
  const [buffer, setBuffer] = useState(was?.operationalBufferCents === undefined ? '' : euroInput(was.operationalBufferCents));
  const [counts, setCounts] = useState(was?.includeInNetWorth ?? true);
  const [color, setColor] = useState(was?.color);
  const [attempts, setAttempts] = useState(0);

  const openingCents = opening.trim() === '' ? 0 : isCard ? parseEuros(opening) : parseSignedEuros(opening);
  const limitCents = parseEuros(limit);
  const bufferCents = buffer.trim() === '' ? undefined : parseEuros(buffer);
  const errors = {
    name: name.trim() === '' ? REQUIRED : undefined,
    opening: openingCents === undefined ? BAD_AMOUNT : undefined,
    date: date === '' ? REQUIRED : date > today ? 'A data de abertura não pode ser futura.' : undefined,
    limit: !isCard ? undefined : limit.trim() === '' ? REQUIRED : limitCents === undefined ? BAD_AMOUNT : undefined,
    buffer: holdsBuffer(type) && buffer.trim() !== '' && bufferCents === undefined ? BAD_AMOUNT : undefined,
  };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};
  // A card is not paid with another one.
  const payers = all.list.filter(({ id: each, value }) => value.type !== 'creditCard' && (!value.archived || each === payerId));

  const submit = () => {
    setAttempts((count) => count + 1);
    if (openingCents === undefined || Object.values(errors).some(Boolean)) return;
    const draft: AccountDraft = {
      name: name.trim(),
      type,
      institution: institution.trim() || undefined,
      openingBalanceCents: isCard ? 0 - openingCents : openingCents,
      openingDate: date,
      operationalBufferCents: holdsBuffer(type) ? bufferCents : undefined,
      includeInNetWorth: counts,
      color,
      creditCard: isCard ? { limitCents: limitCents ?? 0, closingDay, paymentDay, paymentAccountId: payerId || undefined } : undefined,
    };
    void attempt(async () => {
      await saveAccount(id, draft, was);
      showNotice('Guardado');
    });
  };

  return (
    <EditForm attempts={attempts} error={error} isBusy={isBusy} onSubmit={submit} onCancel={leave}>
      <TextField label="Nome" value={name} error={shown.name} autoFocus={!before} onChange={setName} />
      {!isCard && (
        <Field label="Tipo" hint={before && 'O tipo não muda depois de criar a conta.'}>
          {(aria) => (
            <select {...aria} value={type} disabled={before !== undefined} onChange={(e) => setType(e.target.value as FinanceAccountType)} className={control}>
              {TYPES.map((each) => (
                <option key={each} value={each}>
                  {ACCOUNT_LABELS[each]}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <TextField label="Banco ou corretora (opcional)" value={institution} onChange={setInstitution} />
      <AmountField
        label={isCard ? 'Dívida na abertura' : 'Saldo de abertura'}
        value={opening}
        error={shown.opening}
        hint={isCard ? 'O que já devia no cartão nessa data. Vazio se não devia nada.' : 'O que a conta tinha nessa data. Pode ser negativo.'}
        onChange={setOpening}
      />
      <Field label="Data de abertura" error={shown.date} hint="Os movimentos registam-se a partir deste dia.">
        {(aria) => <input {...aria} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={control} />}
      </Field>
      {isCard && (
        <>
          <AmountField label="Limite do cartão" value={limit} error={shown.limit} onChange={setLimit} />
          <div className="grid grid-cols-2 gap-4">
            <Field label="Dia de fecho">{(aria) => <DaySelect aria={aria} value={closingDay} onChange={setClosingDay} />}</Field>
            <Field label="Dia de pagamento">{(aria) => <DaySelect aria={aria} value={paymentDay} onChange={setPaymentDay} />}</Field>
          </div>
          {before && <p className="text-muted-foreground text-sm">Um dia de fecho novo só conta para as compras seguintes.</p>}
          <Field label="Conta que paga o extrato (opcional)">
            {(aria) => <Select {...aria} value={payerId} options={payers} empty="Nenhuma" onChange={setPayerId} />}
          </Field>
        </>
      )}
      {holdsBuffer(type) && <AmountField label="Buffer (opcional)" value={buffer} error={shown.buffer} hint="Valor que quer manter sempre nesta conta." onChange={setBuffer} />}
      <Check label="Conta para o património" checked={counts} onChange={setCounts} />
      <ColorField value={color} onChange={setColor} />
    </EditForm>
  );
}

const DaySelect = ({ aria, value, onChange }: { aria: Aria; value: number; onChange: (day: number) => void }) => (
  <select {...aria} value={value} onChange={(e) => onChange(Number(e.target.value))} className={control}>
    {Array.from({ length: 31 }, (_, index) => (
      <option key={index} value={index + 1}>
        {index + 1}
      </option>
    ))}
  </select>
);
