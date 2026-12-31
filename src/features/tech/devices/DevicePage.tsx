import { createLazyRoute } from '@tanstack/react-router';
import { ShieldCheck } from 'lucide-react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import type { TechDevice } from '../../../contracts/index.ts';
import { formatDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { deviceName, numberOf, possibleWarranty } from '../../../domain/tech/workOrders.ts';
import { deleteDevice } from '../data/deviceWrites.ts';
import { clients, devices, workOrders } from '../data/tech.ts';
import { DeleteButton } from '../DeleteButton.tsx';
import { BackLink, Field, linkClass, Missing, Waiting } from '../parts.tsx';
import { clientHref, clientsHref, deviceHref, editHref, intakeHref, orderHref } from '../search.ts';
import { CATEGORY_LABELS } from '../texts.tsx';
import { OrderHistory } from '../workorders/OrderHistory.tsx';
import { CodeActions } from './CodeActions.tsx';
import { UnlockCode } from './UnlockCode.tsx';

export const Route = createLazyRoute('/tech/equipamentos/$id')({ component: DevicePage });

function DevicePage() {
  const { id } = Route.useParams();
  const { data, failed } = useLive(devices);
  const value = data?.find(id);
  return (
    <div className="space-y-4">
      <BackLink href={value ? clientHref(value.clientId) : clientsHref({})}>{value ? 'Cliente' : 'Clientes'}</BackLink>
      {value ? <Ficha key={id} id={id} device={value} /> : data ? <Missing what="Este equipamento" invalid={data.invalid} /> : <Waiting failed={failed} />}
    </div>
  );
}

/** A device, its unlock code and its repairs (RF-TECH-04, 05, 76). */
function Ficha({ id, device }: { id: string; device: TechDevice }) {
  const today = useToday();
  const { data: orders, failed } = useLive(workOrders);
  const client = useLive(clients).data?.find(device.clientId);
  const warranty = orders && possibleWarranty(orders.list, id, today);
  const until = warranty?.value.repairWarranty.until;
  const code = device.unlockCode;
  const codeOrder = orders?.find(code?.updatedInWo);
  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{deviceName(device)}</h1>
        {warranty && until && (
          <p className="flex items-center gap-2 text-sm">
            <ShieldCheck aria-hidden className="text-module size-4" />
            <span>
              Possível garantia:{' '}
              <HrefLink href={orderHref(warranty.id)} className={linkClass}>
                {numberOf(warranty.value)}
              </HrefLink>
              , até {formatDate(until)}
            </span>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <HrefLink href={intakeHref({ equipamento: id })} className={buttonClass()}>
            Nova reparação
          </HrefLink>
          <HrefLink href={editHref(deviceHref(id))} className={buttonClass({ variant: 'outline' })}>
            Editar
          </HrefLink>
          <DeleteButton
            label="Eliminar"
            title={`Eliminar ${deviceName(device)}?`}
            description={`${code ? 'O código de desbloqueio também é eliminado. ' : ''}Não é possível desfazer.`}
            issue={orders?.list.some(({ value }) => value.deviceId === id) ? 'deviceHasWorkOrders' : undefined}
            remove={() => deleteDevice(id)}
            done="Equipamento eliminado"
            href={clientHref(device.clientId)}
          />
        </div>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Section title="Equipamento">
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Categoria">{CATEGORY_LABELS[device.category]}</Field>
            <Field label="Cliente">
              {client && (
                <HrefLink href={clientHref(device.clientId)} className={linkClass}>
                  {client.name}
                </HrefLink>
              )}
            </Field>
            <Field label="N.º de série ou IMEI">{device.serialOrImei}</Field>
            <Field label="Notas">{device.notes}</Field>
          </dl>
          {/* A new code starts hidden, whoever changed it. */}
          <UnlockCode key={code?.updatedAt} code={code} number={codeOrder && numberOf(codeOrder)} />
          <CodeActions deviceId={id} about={deviceName(device)} code={code} />
        </Section>
        {orders ? <OrderHistory orders={orders.list.filter(({ value }) => value.deviceId === id)} /> : <Waiting failed={failed} />}
      </div>
    </>
  );
}
