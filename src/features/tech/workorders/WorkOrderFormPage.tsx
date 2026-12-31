import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { AmountField, DateField, dateError, REQUIRED, TextArea } from '../../../components/fields.tsx';
import type { TechWorkOrder } from '../../../contracts/index.ts';
import { euroInput } from '../../../core/i18n/format.ts';
import { useToday } from '../../../core/today.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { needsResolution } from '../../../domain/tech/intake.ts';
import { numberOf } from '../../../domain/tech/workOrders.ts';
import { saveOrder } from '../data/orderWrites.ts';
import { workOrders } from '../data/tech.ts';
import { EditPage, SaveForm } from '../EditPage.tsx';
import { orderHref } from '../search.ts';
import { NO_PERSONAL_DATA, priceError, PRICE_HINT, RESOLUTION } from '../texts.tsx';
import { WarrantyFields, warrantyError } from './WarrantyFields.tsx';

export const Route = createLazyRoute('/tech/reparacoes/$id/editar')({ component: WorkOrderFormPage });

function WorkOrderFormPage() {
  const { id } = Route.useParams();
  return (
    <EditPage key={id} id={id} store={workOrders} title={(order) => `Editar ${order ? numberOf(order) : 'reparação'}`} what="Esta reparação">
      {(props) => <Form {...props} />}
    </EditPage>
  );
}

/** The texts, the day, the warranty and, once delivered, the price. The client and the device never change. */
function Form({ id, shown: order, onReload }: { id: string; shown: TechWorkOrder; onReload: () => void }) {
  const today = useToday();
  const { deliveredOn, repairWarranty: was } = order;
  const isDelivered = deliveredOn !== undefined;
  const [problem, setProblem] = useState(order.reportedProblem);
  const [damage, setDamage] = useState(order.visibleDamage ?? '');
  const [diagnosis, setDiagnosis] = useState(order.diagnosis ?? '');
  const [resolution, setResolution] = useState(order.resolution ?? '');
  const [price, setPrice] = useState(() => (order.finalPriceCents === undefined ? '' : euroInput(order.finalPriceCents)));
  const [receivedOn, setReceivedOn] = useState(order.receivedOn);
  const [warranty, setWarranty] = useState({ isOn: was.enabled, days: String(was.days) });
  const [isTried, setTried] = useState(false);

  const errors = {
    problem: problem.trim() ? undefined : REQUIRED,
    resolution: needsResolution(order) && !resolution.trim() ? REQUIRED : undefined,
    price: isDelivered ? priceError(price) : undefined,
    receivedOn: isDelivered && receivedOn > deliveredOn ? 'Data posterior à entrega.' : dateError(receivedOn, { max: today }),
    warranty: warrantyError(warranty),
  };
  const shown: Partial<typeof errors> = isTried ? errors : {};
  const save = () =>
    saveOrder(
      { id, value: order },
      {
        problem,
        damage,
        diagnosis,
        resolution,
        receivedOn,
        hasWarranty: warranty.isOn,
        warrantyDays: warranty.isOn ? Number(warranty.days) : was.days,
        finalPriceCents: isDelivered ? parseEuros(price) : undefined,
      },
    );
  return (
    <SaveForm href={orderHref(id)} onReload={onReload} onAttempt={() => setTried(true)} save={Object.values(errors).some(Boolean) ? undefined : save}>
      <TextArea label="Problema" value={problem} maxLength={1000} hint={NO_PERSONAL_DATA} error={shown.problem} onChange={setProblem} />
      <TextArea label="Danos visíveis (opcional)" value={damage} maxLength={1000} onChange={setDamage} />
      <TextArea label="Diagnóstico (opcional)" value={diagnosis} maxLength={2000} onChange={setDiagnosis} />
      <TextArea label={needsResolution(order) ? RESOLUTION : `${RESOLUTION} (opcional)`} value={resolution} maxLength={2000} error={shown.resolution} onChange={setResolution} />
      {isDelivered && <AmountField label="Valor final" hint={PRICE_HINT} value={price} error={shown.price} onChange={setPrice} />}
      <DateField label="Data de receção" value={receivedOn} max={deliveredOn ?? today} error={shown.receivedOn} onChange={setReceivedOn} />
      <WarrantyFields value={warranty} error={shown.warranty} onChange={setWarranty} />
    </SaveForm>
  );
}
