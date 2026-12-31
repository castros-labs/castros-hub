import { AmountField, Choice, DateField, Field, Select, TextField } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechWorkOrder } from '../../../contracts/index.ts';
import { euroInput, formatCents } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { previewLoss } from '../../../domain/tech/closure.ts';
import { partCost } from '../../../domain/tech/parts.ts';
import { fundingOf } from '../../../domain/tech/payments.ts';
import { settings } from '../data/tech.ts';
import { lossBreakdown } from '../texts.tsx';
import { partName } from '../workorders/PartsSection.tsx';
import { UNTOLD, type Choices, type Destination, type Shelf, type Shipment } from './destinations.ts';

const OPTIONS: readonly (readonly [Destination, string])[] = [
  ['later', 'Decidir depois'],
  ['keep', 'Guardar'],
  ['return', 'Devolver'],
];

/** What the owner does with each part that was bought, and what it all costs. Only for the owner, never for the client. */
export function DestinationFields({ order, shelf, choices, showErrors }: { order: TechWorkOrder; shelf: Shelf; choices: Choices; showErrors: boolean }) {
  const { bought, shipments, destinations } = choices;
  const all = bought.map(({ id }) => id);
  return (
    <div className="space-y-4 border-t pt-4">
      <div className="space-y-2">
        <h3 className="text-sm font-medium">O que faz às peças que comprou?</h3>
        <p className="text-muted-foreground text-sm">«Guardar» põe a peça no stock. «Devolver» manda-a de volta ao fornecedor.</p>
        {bought.length > 1 && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => choices.choose(all, 'keep')}>
              Guardar todas
            </Button>
            <Button variant="outline" size="sm" onClick={() => choices.choose(all, 'return')}>
              Devolver todas
            </Button>
          </div>
        )}
      </div>
      <ul className="space-y-3">
        {bought.map(({ id, value }) => (
          <li key={id} className="space-y-1.5">
            <p className="text-sm font-medium break-words">{partName(value)}</p>
            <p className="text-muted-foreground text-xs">
              {[formatCents(partCost(value)), value.supplierName].filter(Boolean).join(' · ')}
              {value.state === 'ordered' && (choices.of(id) === 'keep' ? ' · A caminho: entra no stock quando a receber na app' : ' · Ainda a caminho')}
            </p>
            <Choice label={`Destino de ${partName(value)}`} options={OPTIONS} value={choices.of(id)} onChange={(destination) => choices.choose([id], destination)} />
          </li>
        ))}
      </ul>
      {shipments.map((shipment) => (
        <ShipmentFields key={shipment.key} shipment={shipment} choices={choices} isOnly={shipments.length === 1} showErrors={showErrors} />
      ))}
      <div className="bg-muted rounded-md p-3 text-sm">
        <p className="font-medium">Prejuízo</p>
        <p>{lossBreakdown(previewLoss(order, shelf.parts, destinations.returns, shelf.claimed))}</p>
        <p className="text-muted-foreground text-xs">Peças + portes pagos + portes da devolução − reembolsos. Só para si.</p>
      </div>
    </div>
  );
}

/** Parts that are sent back together. */
function ShipmentFields({ shipment, choices, isOnly, showErrors }: { shipment: Shipment; choices: Choices; isOnly: boolean; showErrors: boolean }) {
  const today = useToday();
  const { sources } = fundingOf(useLive(settings).data);
  const { parts, cost, text, draft } = shipment;
  const errors = showErrors ? shipment.errors : {};
  const write = (next: Partial<typeof text>) => choices.write(shipment, next);
  const options = [...sources.map(({ key, label }) => ({ id: key, value: { name: label } })), { id: UNTOLD, value: { name: 'Já estavam pagos: não avisar' } }];
  return (
    <fieldset className="space-y-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">Devolução{draft.supplierName && ` a ${draft.supplierName}`}</legend>
      {(parts.length > 1 || !isOnly) && (
        <ul className="space-y-1">
          {parts.map(({ id, value }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="min-w-0 break-words">{partName(value)}</span>
              {parts.length > 1 ? (
                <Button variant="outline" size="sm" onClick={() => choices.split(id)}>
                  Enviar à parte
                </Button>
              ) : (
                choices.isAlone(id) && (
                  <Button variant="outline" size="sm" onClick={() => choices.join(id)}>
                    Juntar
                  </Button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
      <AmountField label="Portes da devolução (opcional)" value={text.shipping} error={errors.shipping} onChange={(shipping) => write({ shipping })} />
      {draft.shippingCents > 0 && (
        <Field label="De onde saíram os portes" error={errors.funding} hint={text.funding === UNTOLD ? 'Contam no prejuízo, sem aviso para a Finance.' : 'A Finance recebe um aviso para confirmar.'}>
          {(aria) => <Select {...aria} value={text.funding} options={options} onChange={(funding) => write({ funding })} />}
        </Field>
      )}
      <AmountField
        label="Reembolso previsto"
        hint="Conta já. A Finance só é avisada quando o marcar como recebido, na app."
        value={text.refund ?? euroInput(cost)}
        error={errors.refund}
        onChange={(refund) => write({ refund })}
      />
      <DateField label="Enviada a" value={text.sentOn} max={today} error={errors.sentOn} onChange={(sentOn) => write({ sentOn })} />
      <TextField label="Tracking (opcional)" value={text.tracking} maxLength={300} onChange={(tracking) => write({ tracking })} />
    </fieldset>
  );
}
