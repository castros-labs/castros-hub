import { createLazyRoute } from '@tanstack/react-router';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import type { TechClient } from '../../../contracts/index.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { formatDate, formatInstantDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { recommendedBy } from '../../../domain/tech/clients.ts';
import { deviceName, possibleWarranty } from '../../../domain/tech/workOrders.ts';
import { clients, devices, workOrders } from '../data/tech.ts';
import { BackLink, Contacts, DeviceIcon, Field, InTheApp, linkClass, Missing, Waiting } from '../parts.tsx';
import { clientHref, clientsHref, deviceHref } from '../search.ts';
import { CATEGORY_LABELS, referralText } from '../texts.tsx';
import { OrderHistory } from '../workorders/OrderHistory.tsx';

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
  const brought = recommendedBy(all.list, id);
  const { answer, history } = client.referral;
  const referrer = answer.referredByClientId;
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
        <InTheApp />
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
          <Section title="Recomendações">
            <dl className="space-y-3">
              <Field label="Recomendado por">
                {referrer !== undefined && all.find(referrer) ? (
                  <HrefLink href={clientHref(referrer)} className={linkClass}>
                    {referralText(answer, all.find)}
                  </HrefLink>
                ) : (
                  referralText(answer, all.find)
                )}
              </Field>
              {brought.length > 0 && (
                <Field label={`Recomendou · ${brought.length}`}>
                  <span className="flex flex-col items-start">
                    {brought.map((other) => (
                      <HrefLink key={other.id} href={clientHref(other.id)} className={linkClass}>
                        {other.value.name}
                      </HrefLink>
                    ))}
                  </span>
                </Field>
              )}
              {(client.referralRewards?.length ?? 0) > 0 && (
                <Field label="Agradecimentos">{client.referralRewards?.map(({ on, note }) => `${formatDate(on)} · ${note}`).join('\n')}</Field>
              )}
              {(history?.length ?? 0) > 0 && (
                <Field label="Respostas anteriores">
                  {history
                    ?.map(({ at, from, to }) => `${formatInstantDate(new Date(at))} · ${referralText(from, all.find)} → ${referralText(to, all.find)}`)
                    .reverse()
                    .join('\n')}
                </Field>
              )}
            </dl>
          </Section>
        </div>
        {ofOrders.data ? <OrderHistory orders={orders} hasDevice /> : <Waiting failed={ofOrders.failed} />}
      </div>
    </>
  );
}
