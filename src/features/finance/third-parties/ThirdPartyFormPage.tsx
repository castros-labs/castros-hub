import { createLazyRoute } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceThirdParty } from '../../../contracts/index.ts';
import { euroInput } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { cleanName, isNameTaken } from '../../../domain/finance/thirdParties.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import type { Doc, Docs } from '../../../core/firebase/documents.ts';
import { thirdParties } from '../data/finance.ts';
import { newId } from '../data/server.ts';
import { savePerson } from '../data/thirdPartyWrites.ts';
import { AmountField, Choice, control, Field } from '../../../components/fields.tsx';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { useFormFocus } from '../../../components/useFormFocus.ts';
import { useAttempt } from '../transactions/ledger.ts';

export const NewRoute = createLazyRoute('/finance/terceiros/nova')({ component: NewPersonPage });
export const EditRoute = createLazyRoute('/finance/terceiros/$id/editar')({ component: EditPersonPage });

const MAX_NAME = 60;

function NewPersonPage() {
  const { data: people, failed } = useLive(thirdParties);
  return <FormPage title="Nova pessoa">{people ? <PersonForm people={people} /> : <Waiting failed={failed} />}</FormPage>;
}

function EditPersonPage() {
  const { id } = EditRoute.useParams();
  const { data: people, failed } = useLive(thirdParties);
  const value = people?.find(id);
  return (
    <FormPage title="Editar pessoa">
      {people && value ? (
        <PersonForm key={id} people={people} before={{ id, value }} />
      ) : people ? (
        <p className="text-sm">Esta pessoa já não existe.</p>
      ) : (
        <Waiting failed={failed} />
      )}
    </FormPage>
  );
}

function PersonForm({ people, before }: { people: Docs<FinanceThirdParty>; before?: Doc<FinanceThirdParty> }) {
  const online = useOnline();
  const leave = useLeave('/finance/terceiros');
  const { attempt, isBusy, error } = useAttempt(leave);
  const [id] = useState(() => before?.id ?? newId());
  const was = before?.value.openingBalanceCents ?? 0;
  const [name, setName] = useState(before?.value.name ?? '');
  const [side, setSide] = useState<'theirs' | 'mine'>(was < 0 ? 'mine' : 'theirs');
  const [amount, setAmount] = useState(was === 0 ? '' : euroInput(Math.abs(was)));
  const [attempts, setAttempts] = useState(0);
  const ref = useFormFocus(attempts);

  const cents = amount.trim() === '' ? 0 : parseEuros(amount);
  const nameError = cleanName(name) === '' ? 'Preencha este campo.' : isNameTaken(name, people.list, id) ? 'Já existe uma pessoa com este nome.' : undefined;
  const amountError = cents === undefined ? 'Valor inválido. Exemplo: 1234,56' : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAttempts((count) => count + 1);
    if (nameError || cents === undefined || !online) return;
    void attempt(async () => {
      await savePerson(id, { name, opening: side === 'mine' ? -cents : cents }, !before);
      showNotice('Guardado');
    });
  };

  return (
    <form ref={ref} onSubmit={submit} noValidate className="space-y-4">
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. O Hub só guarda com ligação.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <Field label="Nome" error={attempts > 0 ? nameError : undefined}>
        {(aria) => (
          <input
            {...aria}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus={!before}
            autoComplete="off"
            maxLength={MAX_NAME}
            className={control}
          />
        )}
      </Field>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">O que já havia por acertar</legend>
        <Choice
          label="Quem devia"
          options={[
            ['theirs', 'Deve-me'],
            ['mine', 'Devo'],
          ]}
          value={side}
          onChange={setSide}
        />
        <AmountField
          label="Saldo inicial (opcional)"
          value={amount}
          error={attempts > 0 ? amountError : undefined}
          hint="De antes do primeiro movimento registado."
          onChange={setAmount}
        />
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!online || isBusy}>
          {isBusy ? 'A guardar…' : 'Guardar'}
        </Button>
        <Button variant="ghost" onClick={leave}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
