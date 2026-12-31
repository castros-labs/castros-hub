import { createLazyRoute } from '@tanstack/react-router';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import type { TechClient } from '../../../contracts/index.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { recommendedBy } from '../../../domain/tech/clients.ts';
import { deviceName, possibleWarranty } from '../../../domain/tech/workOrders.ts';
import { deleteClient } from '../data/clientWrites.ts';
import { clients, devices, workOrders } from '../data/tech.ts';
import { DeleteButton } from '../DeleteButton.tsx';
import { BackLink, Contacts, DeviceIcon, linkClass, Missing, Waiting } from '../parts.tsx';
import { clientHref, clientsHref, deviceHref, editHref, intakeHref } from '../search.ts';
import { CATEGORY_LABELS } from '../texts.tsx';
import { OrderHistory } from '../workorders/OrderHistory.tsx';
import { ReferralSection } from './ReferralSection.tsx';

export const Route = createLazyRoute('/tech/clientes/$id')({ component: ClientPage });

function ClientPage() {
  const { id } = Route.useParams();
  const { data, failed } = useLive(clients);
  const value = data?.find(id);
  return (
    <div className="space-y-4">
      <BackLink href={clientsHref({})}>Clientes</BackLink>
      {data && value ? <Ficha key={id} id={id} client={value} all={data} /> : data ? <Missing what="Este cliente" invalid={data.invalid} /> : <Waiting failed={failed} />}
    </div>
  );
}

/** Contacts, devices, repairs and recommendations of a client (RF-TECH-01…05, 87…89). */
function Ficha({ id, client, all }: { id: string; client: TechClient; all: Docs<TechClient> }) {
  const today = useToday();
  const ofDevices = useLive(devices);
  const ofOrders = useLive(workOrders);
  const own = ofDevices.data?.list.filter(({ value }) => value.clientId === id) ?? [];
  const orders = ofOrders.data?.list.filter(({ value }) => value.clientId === id) ?? [];
  const issue = orders.length > 0 ? 'clientHasWorkOrders' : recommendedBy(all.list, id).length > 0 ? 'clientRecommendedOthers' : undefined;
  return (
    <>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{client.name}</h1>
        <Contacts phone={client.phoneE164} />
        {client.email && (
          <p className="text-sm break-all">
            <a href={`mailto:${client.email}`} className={linkClass}>
              {client.email}
            </a>
          </p>
        )}
        {!client.phoneE164 && !client.email && <p className="text-muted-foreground text-sm">Sem telefone nem e-mail</p>}
        <div className="flex flex-wrap items-center gap-2">
          <HrefLink href={intakeHref({ cliente: id })} className={buttonClass()}>
            Nova reparação
          </HrefLink>
          <HrefLink href={editHref(clientHref(id))} className={buttonClass({ variant: 'outline' })}>
            Editar
          </HrefLink>
          <DeleteButton
            label="Eliminar"
            title={`Eliminar ${client.name}?`}
            description={`${own.length === 0 ? '' : own.length === 1 ? 'O equipamento deste cliente também é eliminado, com o código de desbloqueio. ' : `Os ${own.length} equipamentos deste cliente também são eliminados, com os códigos de desbloqueio. `}Não é possível desfazer.`}
            issue={issue}
            remove={() => deleteClient(id)}
            done="Cliente eliminado"
            href={clientsHref({})}
          />
        </div>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          {client.notes && (
            <Section title="Notas">
              <p className="text-sm break-words whitespace-pre-line">{client.notes}</p>
            </Section>
          )}
          <Section title={`Equipamentos · ${own.length}`}>
            {!ofDevices.data && <Waiting failed={ofDevices.failed} />}
            <ul className="space-y-2">
              {own.map(({ id: deviceId, value }) => (
                <li key={deviceId} className="flex items-center gap-2 text-sm">
                  <DeviceIcon category={value.category} />
                  <span className="min-w-0 break-words">
                    <HrefLink href={deviceHref(deviceId)} className={linkClass}>
                      {deviceName(value)}
                    </HrefLink>
                    <span className="text-muted-foreground block text-xs">
                      {CATEGORY_LABELS[value.category]}
                      {possibleWarranty(orders, deviceId, today) && ' · possível garantia'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Section>
          <ReferralSection id={id} client={client} all={all} />
        </div>
        {ofOrders.data ? <OrderHistory orders={orders} hasDevice /> : <Waiting failed={ofOrders.failed} />}
      </div>
    </>
  );
}
