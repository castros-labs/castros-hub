// What a change of state asks before it is made (RF-TECH-09, 13…15, 78). The app asks the same.
import { Ban, ChevronRight, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { BAD_AMOUNT, AmountField, Choice, DateField, dateError, Field, REQUIRED, Select, TextArea, TextField } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { ModalForm, ModalTitle } from '../../../components/ui/modal.tsx';
import type { TechClosureReason, TechUnlockCode, TechWorkOrder, TechWorkOrderStatus } from '../../../contracts/index.ts';
import { euroInput, formatCents, formatDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { counted } from '../../../domain/shared/text.ts';
import { goneParts, LATER, type Destinations } from '../../../domain/tech/closure.ts';
import { isFromStock, isHere } from '../../../domain/tech/parts.ts';
import { beforeClosing, isBack, isMultipleOf5, startWarranty, type StatusChange } from '../../../domain/tech/status.ts';
import { Stock } from '../../../domain/tech/stock.ts';
import { isCovered, numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import { devices, stockItems, workOrders } from '../data/tech.ts';
import { UnlockCode } from '../devices/UnlockCode.tsx';
import { Waiting } from '../parts.tsx';
import { CLOSURE_LABELS, STATUS_LABELS } from '../texts.tsx';
import { partName } from '../workorders/PartsSection.tsx';
import { DestinationFields } from './DestinationFields.tsx';
import { useDestinations, useShelf } from './destinations.ts';
import { targetsOf } from './targets.ts';

/** What every dialog of the module gets from the flow. */
export type Frame = { about: string; onCancel: () => void; isBusy: boolean; disabled: boolean; error: string };

type ChangeProps = { order: Order; frame: Frame; onChange: (change: StatusChange, extras?: { destinations?: Destinations; confirmedCode?: TechUnlockCode | undefined }) => void };

const NO_PERSONAL_DATA = 'Não escreva aqui dados pessoais do cliente.';

/** Every state it can go to. */
export function StatusMenu({ order, frame, onChoose }: { order: Order; frame: Frame; onChoose: (to: TechWorkOrderStatus) => void }) {
  const { value } = order;
  const targets = targetsOf(value);
  return (
    <div className="space-y-4">
      <ModalTitle about={frame.about}>Mudar estado</ModalTitle>
      <p className="text-sm">
        Agora: <strong className="font-medium">{STATUS_LABELS[value.status]}</strong>
      </p>
      <ul className="space-y-1">
        {targets.map((to) => {
          const back = isBack(value, to);
          const Icon = to === 'closed' ? Ban : back ? Undo2 : ChevronRight;
          return (
            <li key={to}>
              <Button variant="outline" disabled={frame.disabled} onClick={() => onChoose(to)} className="h-auto min-h-11 w-full justify-start text-left whitespace-normal">
                <Icon aria-hidden className="text-module" />
                <span>
                  {STATUS_LABELS[to]}
                  {(to === 'closed' || back) && (
                    <span className="text-muted-foreground block text-xs font-normal">{back ? 'Voltar atrás, com motivo' : 'Cancelada, com motivo'}</span>
                  )}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
      {!value.quote && ['received', 'diagnosing'].includes(value.status) && (
        <p className="text-muted-foreground text-sm">Para «{STATUS_LABELS.awaitingApproval}», faça o orçamento na app Tech.</p>
      )}
      <div className="flex justify-end">
        <Button variant="outline" onClick={frame.onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/** Why it goes one step back. */
export function ReasonForm({ to, frame, onChange }: ChangeProps & { to: TechWorkOrderStatus }) {
  const [note, setNote] = useState('');
  const [attempts, setAttempts] = useState(0);
  const error = note.trim() ? undefined : REQUIRED;
  return (
    <ModalForm
      {...frame}
      title={`Voltar a ${STATUS_LABELS[to]}?`}
      submitLabel="Voltar"
      attempts={attempts}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (!error) onChange({ to, note });
      }}
    >
      <TextField label="Motivo" value={note} maxLength={200} hint={NO_PERSONAL_DATA} error={attempts > 0 ? error : undefined} autoFocus onChange={setNote} />
    </ModalForm>
  );
}

const RESOLUTION = 'Resolução: o que foi feito';
const MAX_RESOLUTION = 2000;

/** What was done, before "Pronta". */
export function ResolutionForm({ frame, onChange }: ChangeProps) {
  const [resolution, setResolution] = useState('');
  const [attempts, setAttempts] = useState(0);
  const error = resolution.trim() ? undefined : REQUIRED;
  return (
    <ModalForm
      {...frame}
      title="Marcar como Pronta"
      submitLabel="Pronta"
      attempts={attempts}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (!error) onChange({ to: 'ready', resolution });
      }}
    >
      <TextArea label={RESOLUTION} value={resolution} maxLength={MAX_RESOLUTION} error={attempts > 0 ? error : undefined} autoFocus onChange={setResolution} />
    </ModalForm>
  );
}

function warrantyText({ repairWarranty: warranty }: TechWorkOrder, on: string, isRework: boolean, partReplaced: boolean | undefined): string {
  if (!warranty.enabled) return 'Sem garantia da reparação.';
  if (isRework && partReplaced === undefined) return warranty.until ? `Garantia atual até ${formatDate(warranty.until)}.` : 'Sem garantia da reparação.';
  const until = !isRework || partReplaced ? startWarranty(warranty, on).until : warranty.until;
  return until === undefined ? 'Sem garantia da reparação.' : `Garantia até ${formatDate(until)}.`;
}

/**
 * Price and day of the delivery, and what happens to the warranty. After a return in warranty nothing is charged: it asks
 * whether a part was replaced instead.
 */
export function DeliveryForm({ order: { value: order }, frame, onChange }: ChangeProps) {
  const today = useToday();
  const isRework = order.deliveredOn !== undefined;
  const needsResolution = !order.resolution;
  const [resolution, setResolution] = useState('');
  const [price, setPrice] = useState(() => (order.finalPriceCents === undefined ? '' : euroInput(order.finalPriceCents)));
  const [on, setOn] = useState(today);
  const [replaced, setReplaced] = useState<'yes' | 'no' | ''>('');
  const [attempts, setAttempts] = useState(0);

  const cents = parseEuros(price);
  // Never before it came in, nor before the delivery it returned from.
  const min = order.deliveredOn ?? order.receivedOn;
  const errors = {
    resolution: needsResolution && !resolution.trim() ? REQUIRED : undefined,
    price: isRework ? undefined : price.trim() === '' ? 'Indique o valor. Sem custos: 0.' : cents === undefined ? BAD_AMOUNT : isMultipleOf5(cents) ? undefined : 'O valor tem de ser múltiplo de 5 €.',
    replaced: isRework && replaced === '' ? 'Responda para calcular a garantia.' : undefined,
    on: dateError(on, { min, max: today, early: order.deliveredOn ? 'Data anterior à primeira entrega.' : 'Data anterior à receção.' }),
  };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};
  return (
    <ModalForm
      {...frame}
      title={isRework ? 'Entregar outra vez' : 'Entregar'}
      submitLabel="Entregar"
      attempts={attempts}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (Object.values(errors).some(Boolean)) return;
        onChange({
          to: 'delivered',
          resolution: needsResolution ? resolution : undefined,
          finalPriceCents: isRework ? undefined : cents,
          deliveredOn: on,
          partReplaced: replaced === 'yes',
        });
      }}
    >
      {needsResolution && <TextArea label={RESOLUTION} value={resolution} maxLength={MAX_RESOLUTION} error={shown.resolution} autoFocus onChange={setResolution} />}
      {isRework ? (
        <Choice
          label="Foi substituída alguma peça?"
          isTitled
          options={[
            ['no', 'Não'],
            ['yes', 'Sim'],
          ]}
          value={replaced}
          error={shown.replaced}
          onChange={setReplaced}
        />
      ) : (
        <AmountField label="Valor final" hint="Múltiplo de 5 €. Sem custos: 0." value={price} error={shown.price} autoFocus={!needsResolution} selects onChange={setPrice} />
      )}
      <DateField label="Data de entrega" value={on} min={min} max={today} error={shown.on} onChange={setOn} />
      {!errors.on && <p className="bg-muted rounded-md p-3 text-sm">{warrantyText(order, on, isRework, replaced === '' ? undefined : replaced === 'yes')}</p>}
    </ModalForm>
  );
}

const REASONS = Object.entries(CLOSURE_LABELS).map(([id, name]) => ({ id: id as TechClosureReason, value: { name } }));

/** "Concluída" is always cancelled, with a reason, and says what happens to the parts (RF-TECH-13, 70). */
export function ClosureForm({ order, reason: initial, frame, onChange }: ChangeProps & { reason?: TechClosureReason | undefined }) {
  const [reason, setReason] = useState<TechClosureReason | undefined>(initial);
  const [note, setNote] = useState('');
  const [attempts, setAttempts] = useState(0);
  const { shelf, failed } = useShelf(order.id);
  const choices = useDestinations(shelf);
  const errors = { reason: reason ? undefined : 'Escolha o motivo.', note: reason === 'other' && !note.trim() ? REQUIRED : undefined };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};
  const hasStock = shelf?.parts.some(({ id, value }) => isFromStock(value) && isHere(value) && !shelf.claimed.has(id));
  return (
    <ModalForm
      {...frame}
      title="Concluir como cancelada"
      submitLabel="Concluir"
      cancelLabel="Voltar"
      destructive
      attempts={attempts}
      disabled={frame.disabled || !shelf}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (errors.reason || errors.note || choices.isWrong) return;
        onChange(
          // Also in the history, which stays when it is reopened.
          { to: 'closed', closureReason: reason, note: reason === 'other' ? note : reason && CLOSURE_LABELS[reason] },
          { destinations: choices.destinations ?? LATER },
        );
      }}
    >
      <p className="text-sm">Terminou sem reparação. O orçamento é gratuito e nada é cobrado.</p>
      <Field label="Motivo" error={shown.reason}>
        {(aria) => <Select {...aria} value={reason ?? ''} options={REASONS} onChange={(id) => setReason(REASONS.find((option) => option.id === id)?.id)} />}
      </Field>
      {reason === 'other' && <TextField label="Qual?" value={note} maxLength={200} hint={NO_PERSONAL_DATA} error={shown.note} onChange={setNote} />}
      {shelf ? (
        <>
          {hasStock && <p className="text-sm">As peças do stock voltam ao stock.</p>}
          {choices.bought.length > 0 && <DestinationFields order={order.value} shelf={shelf} choices={choices} showErrors={attempts > 0} />}
        </>
      ) : (
        <Waiting failed={failed} />
      )}
    </ModalForm>
  );
}

/** The destination that was left for later. */
export function DecisionForm({ order, frame, onDecide }: { order: Order; frame: Frame; onDecide: (destinations: Destinations) => void }) {
  const [attempts, setAttempts] = useState(0);
  const { shelf, failed } = useShelf(order.id);
  const choices = useDestinations(shelf);
  const isEmpty = choices.destinations.keep.length + choices.destinations.returns.length === 0;
  return (
    <ModalForm
      {...frame}
      title="Destino das peças"
      submitLabel="Guardar"
      attempts={attempts}
      disabled={frame.disabled || !shelf}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (!isEmpty && !choices.isWrong) onDecide(choices.destinations);
      }}
    >
      {!shelf ? (
        <Waiting failed={failed} />
      ) : choices.bought.length === 0 ? (
        <p className="text-sm">Já não há peças por decidir.</p>
      ) : (
        <DestinationFields order={order.value} shelf={shelf} choices={choices} showErrors={attempts > 0} />
      )}
      {attempts > 0 && isEmpty && choices.bought.length > 0 && (
        <p role="alert" className="text-destructive text-sm">
          Escolha o destino de alguma peça.
        </p>
      )}
    </ModalForm>
  );
}

/** Some of its parts may not be there any more. */
export function ReopenForm({ order, frame, onChange }: ChangeProps) {
  const today = useToday();
  const { shelf, failed } = useShelf(order.id);
  const items = useLive(stockItems);
  const to = beforeClosing(order.value);
  const gone = shelf && items.data && goneParts(order.value, shelf.parts, new Stock(items.data.list, { at: '', today, woId: order.id, claimed: shelf.claimed })).map(partName);
  return (
    <ModalForm {...frame} title="Reabrir a reparação?" submitLabel="Reabrir" disabled={frame.disabled || !gone} onSubmit={() => onChange({ to })}>
      <p className="text-sm">
        Volta a <strong className="font-medium">{STATUS_LABELS[to]}</strong>, com as peças que ainda puderem voltar.
      </p>
      {!gone ? (
        <Waiting failed={failed || items.failed} />
      ) : (
        gone.length > 0 && (
          <p className="text-sm">
            {gone.length === 1
              ? `Já não volta: ${gone[0]}. Foi devolvida ao fornecedor ou já saiu do stock, e continua a contar no custo.`
              : `Já não voltam: ${gone.join(', ')}. Foram devolvidas ao fornecedor ou já saíram do stock, e continuam a contar no custo.`}{' '}
            Se ainda precisar, adicione outra peça na app.
          </p>
        )
      )}
    </ModalForm>
  );
}

const CODE_NOT_NEEDED = 'Código de desbloqueio não necessário para verificar a anomalia.';

/** "Em Garantia": inside the period or by exception, and whether the unlock code is needed (RF-TECH-15, 78). */
export function ReturnForm({ order, frame, onChange }: ChangeProps) {
  const today = useToday();
  const { value } = order;
  const covered = isCovered(value, today);
  const { until } = value.repairWarranty;
  const device = useLive(devices).data?.find(value.deviceId);
  const orders = useLive(workOrders).data;
  const code = device?.unlockCode;
  const codeOrder = orders?.find(code?.updatedInWo);
  const [isNeeded, setNeeded] = useState<'yes' | 'no' | ''>('');
  const [isSame, setSame] = useState<'yes' | 'no' | ''>('');
  const [attempts, setAttempts] = useState(0);
  const asksSame = isNeeded === 'yes' && code !== undefined;
  const errors = { needed: isNeeded === '' ? 'Escolha uma opção.' : undefined, same: asksSame && isSame === '' ? 'Escolha uma opção.' : undefined };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};
  return (
    <ModalForm
      {...frame}
      title={covered ? 'Voltou em garantia' : 'Aceitar fora da garantia?'}
      submitLabel={covered ? 'Receber' : 'Aceitar e receber'}
      attempts={attempts}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (errors.needed || errors.same) return;
        onChange({ to: 'inWarranty', confirmed: !covered, note: isNeeded === 'no' ? CODE_NOT_NEEDED : undefined }, { confirmedCode: asksSame && isSame === 'yes' ? code : undefined });
      }}
    >
      <p className="text-sm">
        {until === undefined ? 'Esta reparação foi entregue sem garantia.' : covered ? `Garantia até ${formatDate(until)}.` : `A garantia terminou a ${formatDate(until)}.`}
      </p>
      <Choice
        label="É necessário o código de desbloqueio para verificar a anomalia?"
        isTitled
        options={[
          ['no', 'Não'],
          ['yes', 'Sim'],
        ]}
        value={isNeeded}
        error={shown.needed}
        onChange={setNeeded}
      />
      {isNeeded === 'yes' && !code && <p className="text-sm">Não há código guardado. Escreva-o na app, na ficha do equipamento.</p>}
      {asksSame && (
        <>
          <UnlockCode key={code.updatedAt} code={code} number={codeOrder && numberOf(codeOrder)} />
          <Choice
            label="Ainda é este?"
            isTitled
            options={[
              ['no', 'Não'],
              ['yes', 'Sim'],
            ]}
            value={isSame}
            error={shown.same}
            onChange={setSame}
          />
          {isSame === 'no' && <p className="text-sm">Altere-o na app, na ficha do equipamento.</p>}
        </>
      )}
    </ModalForm>
  );
}

/** Parts of the quote that the stock does not have enough of. */
function useShortages({ id, value: { quoteInternal } }: Order): string[] {
  const { shelf } = useShelf(id);
  const items = useLive(stockItems).data;
  return (quoteInternal?.input.lines ?? []).flatMap((line) => {
    const item = items?.find(line.stockItemId);
    if (!shelf || !item) return [];
    const part = shelf.parts.find((other) => other.id === line.id)?.value;
    const available = item.quantityOnHand + (part?.stockItemId === line.stockItemId && part ? part.quantity : 0);
    if (available >= line.quantity) return [];
    return [`${line.description}: só tem ${counted(available, 'unidade', 'unidades')} em stock. Pode continuar, mas acerte depois a quantidade.`];
  });
}

/** Day the client accepted the quote. `to`: the state it goes to, when it skips waiting for the parts. */
export function ApprovalForm({ order, to, frame, onApprove }: { order: Order; to?: TechWorkOrderStatus | undefined; frame: Frame; onApprove: (on: string) => void }) {
  const today = useToday();
  const [on, setOn] = useState(today);
  const [attempts, setAttempts] = useState(0);
  const shortages = useShortages(order);
  const { quote } = order.value;
  const error = dateError(on, { min: quote?.sentOn, max: today, early: 'Data anterior ao envio do orçamento.' });
  if (!quote) return null;
  return (
    <ModalForm
      {...frame}
      title="O cliente aprovou"
      submitLabel="Aprovado"
      attempts={attempts}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (!error) onApprove(on);
      }}
    >
      <p className="text-sm">
        Orçamento de {formatCents(quote.totalCents)}. {quote.lines.length === 0 ? 'O valor fica fechado.' : 'O valor e os preços das peças ficam fechados.'}
        {to && ` A reparação passa a ${STATUS_LABELS[to]}.`}
      </p>
      {shortages.map((shortage) => (
        <p key={shortage} className="text-sm">
          {shortage}
        </p>
      ))}
      <DateField label="Aprovado a" value={on} min={quote.sentOn} max={today} error={attempts > 0 ? error : undefined} onChange={setOn} />
    </ModalForm>
  );
}

/** The client refused a new quote, and there is one approved before. */
export function PutBackForm({ order: { value }, frame, onPutBack, onEnd }: { order: Order; frame: Frame; onPutBack: () => void; onEnd: () => void }) {
  const previous = value.previousQuote;
  if (!previous) return null;
  return (
    <ModalForm
      {...frame}
      title="O cliente recusou o novo orçamento"
      submitLabel="Repor o aprovado"
      onSubmit={onPutBack}
      extra={
        <Button variant="outline" onClick={onEnd} disabled={frame.isBusy}>
          Cancelar a reparação
        </Button>
      }
      cancelLabel="Voltar"
    >
      <p className="text-sm">
        Pode repor o orçamento aprovado antes, de {formatCents(previous.quote.totalCents)}: a reparação volta a {STATUS_LABELS[previous.status]}. Ou cancelar a reparação.
      </p>
    </ModalForm>
  );
}
