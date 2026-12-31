import { createLazyRoute, useBlocker, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { showNotice } from '../../../components/notice.tsx';
import { Section } from '../../../components/Section.tsx';
import { Choice, DateField, dateError, REQUIRED, TextArea } from '../../../components/fields.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import type { TechClient, TechDevice, TechWorkOrder } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import { EditForm } from '../../../core/EditForm.tsx';
import type { Doc, Docs } from '../../../core/firebase/documents.ts';
import { formatDate } from '../../../core/i18n/format.ts';
import { useLeave } from '../../../core/leave.ts';
import { arrival, useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { counted } from '../../../domain/shared/text.ts';
import { duplicatesOf } from '../../../domain/tech/clients.ts';
import { CODE_NOT_NEEDED, DEFAULT_WARRANTY_DAYS } from '../../../domain/tech/intake.ts';
import { deviceName, numberOf, possibleWarranty } from '../../../domain/tech/workOrders.ts';
import { ClientFields, clientDraft, clientErrors, clientText } from '../clients/ClientFields.tsx';
import { ClientPicker } from '../clients/ClientPicker.tsx';
import { ReferralFields, referralAnswer, referralError, referralFields } from '../clients/ReferralFields.tsx';
import { createRepair, isNumbering, newIntake, type IntakeDraft } from '../data/intakeWrites.ts';
import { clients, devices, workOrders } from '../data/tech.ts';
import { answerOf, CodeQuestion, NO_REPLY, replyErrors } from '../devices/CodeQuestion.tsx';
import { DeviceFields, deviceDraft, deviceErrors, deviceText } from '../devices/DeviceFields.tsx';
import { DeviceIcon, Missing, Waiting } from '../parts.tsx';
import { benchHref, orderHref } from '../search.ts';
import { errorText } from '../status/errors.ts';
import { CATEGORY_LABELS, NO_PERSONAL_DATA, phoneText } from '../texts.tsx';
import { WarrantyFields, warrantyError } from '../workorders/WarrantyFields.tsx';

export const Route = createLazyRoute('/tech/reparacoes/nova')({ component: IntakePage });

/** "Nova reparação" (RF-TECH-06, 07): everything on one page. Nothing is written until the end. */
function IntakePage() {
  const { cliente, equipamento } = Route.useSearch();
  const people = useLive(clients);
  const machines = useLive(devices);
  const orders = useLive(workOrders);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Nova reparação</h1>
      {people.data && machines.data && orders.data ? (
        <Start key={`${cliente}/${equipamento}`} clientId={cliente} deviceId={equipamento} people={people.data} machines={machines.data} orders={orders.data} />
      ) : (
        <Waiting failed={people.failed || machines.failed || orders.failed} />
      )}
    </div>
  );
}

type Books = { people: Docs<TechClient>; machines: Docs<TechDevice>; orders: Docs<TechWorkOrder> };

/** From the page of a client or of a device, that part is already chosen. */
function Start({ clientId, deviceId, ...books }: Books & { clientId: string | undefined; deviceId: string | undefined }) {
  const { people, machines } = books;
  const [start] = useState(() => ({ deviceId, clientId: machines.find(deviceId)?.clientId ?? clientId }));
  const [isMissing] = useState(() => (deviceId !== undefined && !machines.find(deviceId) ? 'device' : start.clientId !== undefined && !people.find(start.clientId) ? 'client' : undefined));
  if (isMissing) return <Missing what={isMissing === 'device' ? 'Este equipamento' : 'Este cliente'} invalid={isMissing === 'device' ? machines.invalid : people.invalid} />;
  return <IntakeForm {...books} start={start} />;
}

const NOTHING_TYPED = {
  client: clientText(),
  referral: referralFields(),
  /** The clients that look the same, once the owner says it is another one. */
  accepted: '',
  device: deviceText(),
  /** Whether the code is needed, on a possible warranty. */
  needed: '' as '' | 'yes' | 'no',
  reply: NO_REPLY,
  problem: '',
  damage: '',
  warranty: { isOn: true, days: String(DEFAULT_WARRANTY_DAYS) },
};

/** `isNew…`: the form is open instead of the list. */
type State = typeof NOTHING_TYPED & { clientId: string | undefined; isNewClient: boolean; deviceId: string | undefined; isNewDevice: boolean; receivedOn: string };

function IntakeForm({ people, machines, orders, start }: Books & { start: { clientId: string | undefined; deviceId: string | undefined } }) {
  const today = useToday();
  const navigate = useNavigate();
  const leave = useLeave(benchHref());
  const isFirst = useIsFirst(orders);
  const { attempt, isBusy, error, isHere } = useAttempt(errorText);
  const [intake] = useState(newIntake);
  const [initial] = useState<State>(() => ({ ...NOTHING_TYPED, ...start, isNewClient: people.list.length === 0 && people.invalid === 0, isNewDevice: false, receivedOn: today }));
  const [state, setState] = useState(initial);
  const [attempts, setAttempts] = useState(0);
  const isDone = useRef(false);
  const set = (next: Partial<State>) => setState((now) => ({ ...now, ...next }));

  // Another device can delete them meanwhile.
  const client = state.isNewClient ? undefined : people.find(state.clientId);
  const own = client ? machines.list.filter(({ value }) => value.clientId === state.clientId) : [];
  const isNewDevice = state.isNewDevice || own.length === 0;
  const device = isNewDevice ? undefined : own.find(({ id }) => id === state.deviceId);
  const hasClient = state.isNewClient || client !== undefined;
  const hasDevice = hasClient && (isNewDevice || device !== undefined);
  const covered = device && possibleWarranty(orders.list, device.id, today);
  const stored = device?.value.unlockCode;
  const codeOrder = orders.find(stored?.updatedInWo);
  const asksCode = hasDevice && (!covered || state.needed === 'yes');

  const same = state.isNewClient ? duplicatesOf(people.list, state.client.name, clientDraft(state.client).phoneE164) : [];
  const sameKey = same.map(({ id }) => id).join();
  const isRepeated = same.length > 0 && state.accepted !== sameKey;

  const ofClient = clientErrors(state.client);
  const errors = {
    picker: hasClient ? undefined : 'Escolha o cliente, ou crie um novo.',
    client: state.isNewClient ? { ...ofClient, name: ofClient.name ?? (isRepeated ? 'Já existe um cliente com este nome ou telefone. Diga em baixo se é o mesmo.' : undefined) } : {},
    referral: state.isNewClient ? referralError(state.referral, people.list) : undefined,
    chosen: hasClient && !hasDevice ? 'Escolha o equipamento, ou crie um novo.' : undefined,
    device: hasClient && isNewDevice ? deviceErrors(state.device) : {},
    needed: covered && state.needed === '' ? 'Escolha uma opção.' : undefined,
    code: asksCode ? replyErrors(state.reply, stored) : {},
    problem: state.problem.trim() ? undefined : REQUIRED,
    receivedOn: dateError(state.receivedOn, { max: today }),
    warranty: warrantyError(state.warranty),
  };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};
  const isWrong = Object.values(errors).some((each) => (typeof each === 'object' ? Object.values(each).some(Boolean) : each));

  const blocker = useBlocker({
    shouldBlockFn: () => !isDone.current && stable(state) !== stable(initial),
    enableBeforeUnload: () => !isDone.current && stable(state) !== stable(initial),
    withResolver: true,
  });

  const submit = () => {
    setAttempts(attempts + 1);
    const newDevice = deviceDraft(state.device);
    const chosenClient: IntakeDraft['client'] | undefined = state.isNewClient
      ? { draft: clientDraft(state.client), answer: referralAnswer(state.referral) }
      : state.clientId === undefined
        ? undefined
        : { id: state.clientId };
    const chosenDevice: IntakeDraft['device'] | undefined = device ? { id: device.id } : newDevice && { draft: newDevice };
    if (isDone.current || isWrong || !chosenClient || !chosenDevice) return;
    const draft: IntakeDraft = {
      client: chosenClient,
      device: chosenDevice,
      code: asksCode ? answerOf(state.reply, stored) : undefined,
      repair: {
        problem: state.problem,
        damage: state.damage,
        receivedOn: state.receivedOn,
        hasWarranty: state.warranty.isOn,
        warrantyDays: state.warranty.isOn ? Number(state.warranty.days) : DEFAULT_WARRANTY_DAYS,
        note: covered && state.needed === 'no' ? CODE_NOT_NEEDED : undefined,
      },
    };
    void attempt(async () => {
      const { number, isUnsure } = await createRepair(intake, draft);
      isDone.current = true;
      await arrival(workOrders, ({ find }) => find(intake.orderId) !== undefined);
      showNotice(
        isUnsure
          ? `${number} já tinha sido criada numa tentativa anterior. Confirme se os dados estão certos.`
          : `${number} criada. O comprovativo e as fotografias fazem-se na app.`,
      );
      if (isHere.current) await navigate({ href: orderHref(intake.orderId), replace: true });
    });
  };

  const resetDevice = { deviceId: undefined, isNewDevice: false, device: NOTHING_TYPED.device, needed: '' as const, reply: NO_REPLY };
  const pickClient = (clientId: string) => set({ ...resetDevice, clientId, isNewClient: false });
  const pickDevice = (next: { deviceId: string | undefined; isNewDevice: boolean }) => set({ ...next, needed: '', reply: NO_REPLY });

  return (
    <>
      <EditForm attempts={attempts} error={error} isBusy={isBusy} submitLabel="Criar reparação" onSubmit={submit} onCancel={leave}>
        {isFirst && (
          <p className="bg-muted rounded-md p-3 text-sm">
            Esta será a WO-0001. Para começar noutro número, escolha-o primeiro nas Definições da app Tech: depois já não muda.
          </p>
        )}
        <Section title="Cliente">
          {client ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0">
                <span className="block font-medium break-words">{client.name}</span>
                <span className="text-muted-foreground block text-xs">{client.phoneE164 ? phoneText(client.phoneE164) : 'Sem telefone'}</span>
              </span>
              <Button variant="outline" size="sm" autoFocus onClick={() => set({ ...resetDevice, clientId: undefined })}>
                Trocar cliente
              </Button>
            </div>
          ) : state.isNewClient ? (
            <div className="space-y-4">
              {people.list.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-auto min-h-8 max-w-full whitespace-normal"
                  onClick={() => set({ ...resetDevice, isNewClient: false, clientId: undefined })}
                >
                  Escolher um cliente existente
                </Button>
              )}
              <ClientFields text={state.client} errors={shown.client ?? {}} autoFocus onChange={(text) => set({ client: text })} />
              {isRepeated && <SameClient same={same} machines={machines} onUse={pickClient} onCreate={() => set({ accepted: sameKey })} />}
              <ReferralFields value={state.referral} clients={people.list} error={shown.referral} onChange={(referral) => set({ referral })} />
            </div>
          ) : (
            <div className="space-y-3">
              <ClientPicker label="Pesquisar cliente" clients={people.list} error={shown.picker} autoFocus onPick={pickClient} />
              <Button variant="outline" size="sm" onClick={() => set({ ...resetDevice, isNewClient: true, clientId: undefined })}>
                Novo cliente
              </Button>
            </div>
          )}
        </Section>

        {hasClient && (
          <Section title="Equipamento">
            <div className="space-y-4">
              {own.length > 0 && (
                <DeviceList own={own} orders={orders} today={today} deviceId={device?.id} isNew={isNewDevice} error={shown.chosen} onPick={pickDevice} />
              )}
              {covered && (
                <div className="space-y-2 rounded-md border p-3 text-sm">
                  <p>
                    <strong className="font-medium">Possível garantia: {numberOf(covered.value)}</strong>
                    {covered.value.repairWarranty.until && `, até ${formatDate(covered.value.repairWarranty.until)}`}. Se for a mesma avaria, abra essa reparação e passe-a a Em Garantia.
                  </p>
                  <HrefLink href={orderHref(covered.id)} className={buttonClass({ variant: 'outline', size: 'sm' })}>
                    Abrir {numberOf(covered.value)}
                  </HrefLink>
                </div>
              )}
              {isNewDevice && <DeviceFields text={state.device} errors={shown.device ?? {}} onChange={(text) => set({ device: text })} />}
            </div>
          </Section>
        )}

        {hasDevice && (
          <Section title="Código de desbloqueio">
            <div className="space-y-4">
              {covered && (
                <Choice<State['needed']>
                  label="Para criar outra reparação: é necessário o código de desbloqueio para verificar a anomalia?"
                  isTitled
                  options={[
                    ['no', 'Não'],
                    ['yes', 'Sim'],
                  ]}
                  value={state.needed}
                  error={shown.needed}
                  onChange={(needed) => set({ needed })}
                />
              )}
              {asksCode && <CodeQuestion reply={state.reply} stored={stored} number={codeOrder && numberOf(codeOrder)} errors={shown.code ?? {}} onChange={(reply) => set({ reply })} />}
            </div>
          </Section>
        )}

        <Section title="Reparação">
          <div className="space-y-4">
            <TextArea label="Problema" value={state.problem} maxLength={1000} hint={NO_PERSONAL_DATA} error={shown.problem} onChange={(problem) => set({ problem })} />
            <TextArea label="Danos visíveis (opcional)" value={state.damage} maxLength={1000} rows={2} onChange={(damage) => set({ damage })} />
            <DateField label="Data de receção" value={state.receivedOn} max={today} error={shown.receivedOn} onChange={(receivedOn) => set({ receivedOn })} />
            <WarrantyFields value={state.warranty} error={shown.warranty} onChange={(warranty) => set({ warranty })} />
          </div>
        </Section>
      </EditForm>
      <ConfirmDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(isOpen) => !isOpen && blocker.reset?.()}
        title="Desistir da receção?"
        description={isBusy ? 'A reparação está a ser guardada e pode ficar criada na mesma.' : 'Nada do que preencheu fica gravado.'}
        confirmLabel="Desistir"
        cancelLabel="Continuar"
        destructive
        onConfirm={() => blocker.proceed?.()}
      />
    </>
  );
}

/** No repair has a number yet: after this one, the first number can no longer be chosen. */
function useIsFirst(orders: Docs<TechWorkOrder>): boolean {
  const [isFirst, setFirst] = useState(false);
  const mayBe = orders.invalid === 0 && orders.list.every(({ value }) => value.woNumber === null);
  useEffect(() => {
    if (!mayBe) return;
    let isHere = true;
    // Without an answer it says nothing: the server decides the number in any case.
    isNumbering().then(
      (hasStarted) => isHere && setFirst(!hasStarted),
      () => undefined,
    );
    return () => {
      isHere = false;
    };
  }, [mayBe]);
  return isFirst && mayBe;
}

/** RF-TECH-01: the same name or phone. The owner decides. */
function SameClient({ same, machines, onUse, onCreate }: { same: readonly Doc<TechClient>[]; machines: Docs<TechDevice>; onUse: (id: string) => void; onCreate: () => void }) {
  return (
    <div role="status" className="space-y-3 rounded-md border p-3 text-sm">
      <ul className="space-y-2">
        {same.slice(0, 3).map(({ id, value }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              <strong className="font-medium">Já existe: {value.name}</strong>
              <span className="text-muted-foreground block text-xs">
                {[value.phoneE164 ? phoneText(value.phoneE164) : (value.email ?? 'Sem telefone nem e-mail'), counted(machines.list.filter((each) => each.value.clientId === id).length, 'equipamento', 'equipamentos')].join(' · ')}
              </span>
            </span>
            <Button size="sm" onClick={() => onUse(id)}>
              Usar este
            </Button>
          </li>
        ))}
      </ul>
      {same.length > 3 && <p>E mais {same.length - 3} com o mesmo nome ou telefone.</p>}
      <Button variant="outline" size="sm" onClick={onCreate}>
        É outra pessoa: criar na mesma
      </Button>
    </div>
  );
}

function DeviceList({
  own,
  orders,
  today,
  deviceId,
  isNew,
  error,
  onPick,
}: {
  own: readonly Doc<TechDevice>[];
  orders: Docs<TechWorkOrder>;
  today: string;
  deviceId: string | undefined;
  isNew: boolean;
  error: string | undefined;
  onPick: (next: { deviceId: string | undefined; isNewDevice: boolean }) => void;
}) {
  const row = 'has-checked:border-primary has-focus-visible:ring-ring/50 flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm has-focus-visible:ring-[3px]';
  const radio = { type: 'radio', name: 'device', 'aria-invalid': error !== undefined, 'aria-describedby': error && 'device-note', className: 'size-4 shrink-0' } as const;
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="sr-only">Equipamento do cliente</legend>
      {own.map(({ id, value }) => (
        <label key={id} className={row}>
          <input {...radio} checked={deviceId === id} onChange={() => onPick({ deviceId: id, isNewDevice: false })} />
          <DeviceIcon category={value.category} />
          <span className="min-w-0 break-words">
            {deviceName(value)}
            <span className="text-muted-foreground block text-xs">
              {[CATEGORY_LABELS[value.category], value.serialOrImei, possibleWarranty(orders.list, id, today) && 'possível garantia'].filter(Boolean).join(' · ')}
            </span>
          </span>
        </label>
      ))}
      <label className={row}>
        <input {...radio} checked={isNew} onChange={() => onPick({ deviceId: undefined, isNewDevice: true })} />
        Novo equipamento
      </label>
      {error && (
        <p id="device-note" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </fieldset>
  );
}
