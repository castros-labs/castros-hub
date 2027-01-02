import { createLazyRoute } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import type { TechClaim, TechPart, TechWorkOrder } from '../../../contracts/index.ts';
import type { Doc, Docs } from '../../../core/firebase/documents.ts';
import { formatCents, formatDate, formatInstant } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { counted } from '../../../domain/shared/text.ts';
import { claimCost, isOpenClaim } from '../../../domain/tech/claims.ts';
import { isUndecided, needsDecision, withCosts } from '../../../domain/tech/parts.ts';
import { costOf, profitOf } from '../../../domain/tech/payments.ts';
import { isPlanned } from '../../../domain/tech/purchases.ts';
import { deviceName, historyOf, isCovered, numberOf } from '../../../domain/tech/workOrders.ts';
import { OrderAge } from '../bench/OrderAge.tsx';
import { ClaimDetails, claimMoneyRows } from '../claims/ClaimDetails.tsx';
import { deleteOrder } from '../data/orderWrites.ts';
import { claims, clients, devices, documents, parts, photos, settings, workOrders } from '../data/tech.ts';
import { DeleteButton } from '../DeleteButton.tsx';
import { CodeActions } from '../devices/CodeActions.tsx';
import { UnlockCode } from '../devices/UnlockCode.tsx';
import { useAlertDays } from '../hooks.ts';
import { usePartFlow } from '../orders/usePartFlow.tsx';
import { Amount, BackLink, Contacts, DeviceIcon, Field, linkClass, Missing, OwnerOnly, Waiting } from '../parts.tsx';
import { benchHref, clientHref, deviceHref, editHref, orderHref } from '../search.ts';
import { StatusActions } from '../status/StatusActions.tsx';
import { useStatusFlow } from '../status/useStatusFlow.tsx';
import { CATEGORY_LABELS, claimCostText, closureText, lossBreakdown, STATUS_LABELS } from '../texts.tsx';
import { FilesSection } from './FilesSection.tsx';
import { partCostRows, PartsSection } from './PartsSection.tsx';
import { PaymentSection } from './PaymentSection.tsx';
import { QuoteForecast, QuoteSection } from './QuoteSection.tsx';

export const Route = createLazyRoute('/tech/reparacoes/$id')({ component: WorkOrderPage });

function WorkOrderPage() {
  const { id } = Route.useParams();
  const { data, failed } = useLive(workOrders);
  const value = data?.find(id);
  return (
    <div className="space-y-4">
      <BackLink href={benchHref()}>Bancada</BackLink>
      {data && value ? <Ficha key={id} id={id} order={value} orders={data} /> : data ? <Missing what="Esta reparação" invalid={data.invalid} /> : <Waiting failed={failed} />}
    </div>
  );
}

/** One work order, whole (RF-TECH-91), with its state and its payments to change (RF-TECH-09, 25, 27). */
function Ficha({ id, order, orders }: { id: string; order: TechWorkOrder; orders: Docs<TechWorkOrder> }) {
  const today = useToday();
  const days = useAlertDays();
  const client = useLive(clients).data?.find(order.clientId);
  const device = useLive(devices).data?.find(order.deviceId);
  const allClaims = useLive(claims).data;
  const ofParts = useLive(parts(id));
  const ofPhotos = useLive(photos(id));
  const ofDocuments = useLive(documents(id));
  const { flow, dialog } = useStatusFlow();
  const { flow: partFlow, dialog: partDialog } = usePartFlow({ id, value: order }, ofParts.data?.list ?? []);

  const { deviceSnapshot, closure, warrantyReopenCount: returns, finalPriceCents } = order;
  const own = allClaims?.list.filter(({ value }) => value.woId === id) ?? [];
  const ownParts = ofParts.data?.list.map(({ value }) => value) ?? [];
  const isToDecide = needsDecision(order) && ownParts.some(isUndecided);
  const toBuy = ofParts.data?.list.filter(({ value }) => isPlanned(value)) ?? [];
  const code = device?.unlockCode;
  const codeOrder = orders.find(code?.updatedInWo);

  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">
          {numberOf(order)} · {deviceName(deviceSnapshot)}
        </h1>
        <p className="text-lg">
          {STATUS_LABELS[order.status]} · <OrderAge order={order} today={today} days={days} />
        </p>
        {closure && <p className="text-sm">{closureText(closure)}</p>}
        {returns > 0 && <p className="text-sm">Garantia: {counted(returns, 'reabertura', 'reaberturas')}</p>}
      </header>
      <StatusActions order={{ id, value: order }} flow={flow} toBuy={toBuy.length} onBuy={() => partFlow.buy(toBuy)} />
      {isToDecide && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
          <p className="font-medium">Falta dizer o destino das peças compradas. Até lá, contam todas no prejuízo.</p>
          <Button size="sm" disabled={flow.disabled} onClick={() => flow.decide({ id, value: order })}>
            Decidir destino
          </Button>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          <Section
            title="Reparação"
            action={
              <HrefLink href={editHref(orderHref(id))} className={buttonClass({ variant: 'outline', size: 'sm' })}>
                Editar
              </HrefLink>
            }
          >
            <dl className="grid gap-3 sm:grid-cols-2">
              <Field label="Problema">{order.reportedProblem}</Field>
              <Field label="Danos visíveis">{order.visibleDamage}</Field>
              <Field label="Diagnóstico">{order.diagnosis}</Field>
              <Field label="Resolução">{order.resolution}</Field>
              <Field label="Recebida">{formatDate(order.receivedOn)}</Field>
              <Field label="Entregue">{order.deliveredOn && formatDate(order.deliveredOn)}</Field>
              <Field label="Entregue outra vez">{order.redeliveredOn && formatDate(order.redeliveredOn)}</Field>
              <Field label="Garantia da reparação">{!closure && warrantyText(order, today)}</Field>
            </dl>
          </Section>
          <QuoteSection id={id} order={order} phone={client?.phoneE164} />
          {ofParts.data ? (
            <PartsSection order={order} parts={ofParts.data} claims={allClaims} orders={orders} today={today} days={days} flow={partFlow} />
          ) : (
            <Section title="Peças">
              <Waiting failed={ofParts.failed} />
            </Section>
          )}
          {own.length > 0 && (
            <Section title={`Reclamações ao fornecedor · ${counted(own.filter(({ value }) => isOpenClaim(value)).length, 'por resolver', 'por resolver')}`}>
              <div className="divide-y">
                {own.map(({ id: claimId, value }) => (
                  <ClaimDetails key={claimId} claim={value} today={today} days={days} />
                ))}
              </div>
            </Section>
          )}
          <FilesSection photos={ofPhotos} documents={ofDocuments} />
        </div>

        <div className="min-w-0 space-y-4">
          <Section title="Cliente">
            <p className="text-sm break-words">
              {client ? (
                <HrefLink href={clientHref(order.clientId)} className={linkClass}>
                  {client.name}
                </HrefLink>
              ) : (
                order.clientSnapshot.name
              )}
            </p>
            <Contacts phone={client?.phoneE164} />
          </Section>
          <Section title="Equipamento">
            <p className="flex items-center gap-2 text-sm">
              <DeviceIcon category={deviceSnapshot.category} />
              <span className="min-w-0 break-words">
                {device ? (
                  <HrefLink href={deviceHref(order.deviceId)} className={linkClass}>
                    {deviceName(device)}
                  </HrefLink>
                ) : (
                  deviceName(deviceSnapshot)
                )}
                <span className="text-muted-foreground block text-xs">
                  {[CATEGORY_LABELS[deviceSnapshot.category], device?.serialOrImei].filter(Boolean).join(' · ')}
                </span>
              </span>
            </p>
            {/* A new code starts hidden, whoever changed it. */}
            {device && (
              <>
                <UnlockCode key={code?.updatedAt} code={code} number={codeOrder && numberOf(codeOrder)} />
                <CodeActions deviceId={order.deviceId} about={deviceName(device)} code={code} woId={id} />
              </>
            )}
          </Section>
          <PaymentSection order={{ id, value: order }} flow={flow} />
          {ofParts.data && <Money order={order} parts={ofParts.data} claims={own} finalPrice={finalPriceCents} />}
          <History order={order} />
          {order.status === 'received' && (
            <DeleteButton
              label="Eliminar reparação"
              title={`Eliminar ${numberOf(order)}?`}
              description={`${order.woNumber === null ? '' : 'O número não volta a ser usado. '}O cliente e o equipamento ficam. Não é possível desfazer.`}
              issue={order.photoCount > 0 || (ofDocuments.data?.list.length ?? 0) > 0 ? 'hasFiles' : undefined}
              remove={() => deleteOrder(id)}
              done="Reparação eliminada"
              href={benchHref()}
            />
          )}
        </div>
      </div>
      {dialog}
      {partDialog}
    </>
  );
}

function warrantyText(order: TechWorkOrder, today: string): string {
  const { enabled, days, until } = order.repairWarranty;
  if (!enabled) return 'Sem garantia';
  const length = counted(days, 'dia', 'dias');
  return until === undefined ? `${length}, a contar da entrega` : `${length}, ${isCovered(order, today) ? 'até' : 'terminou a'} ${formatDate(until)}`;
}

const Rows = ({ rows }: { rows: readonly (readonly [string, string])[] }): ReactNode =>
  rows.map(([label, value], i) => <Amount key={`${label}${i}`} label={label} value={value} />);

/** Costs, profit or loss. Added up from the parts: the sums kept in the work order can be behind. */
function Money({
  order,
  parts: all,
  claims: own,
  finalPrice,
}: {
  order: TechWorkOrder;
  parts: Docs<TechPart>;
  claims: readonly Doc<TechClaim>[];
  finalPrice: number | undefined;
}) {
  const pricing = useLive(settings).data?.pricing;
  const costed = withCosts(order, all.list.map(({ value }) => value));
  const cost = costOf(costed);
  const profit = profitOf(costed);
  const isClosed = order.status === 'closed';
  const claimRows = own.flatMap(({ value }) => claimMoneyRows(value));
  const claimsCost = own.reduce((total, { value }) => total + claimCost(value), 0);
  return (
    <OwnerOnly about={isClosed ? 'Custos e prejuízo' : 'Custos, margem e lucro'}>
      {order.quote && order.quoteInternal && <QuoteForecast quote={order.quote} internal={order.quoteInternal} pricing={pricing} />}
      <div className="space-y-1">
        <h3 className="text-sm font-medium">Custos reais</h3>
        <dl className="space-y-1">
          <Rows rows={partCostRows(all)} />
          <Amount label="Custo das peças" value={formatCents(cost.parts)} isStrong />
          {cost.shipping > 0 && <Amount label="Custo dos portes" value={formatCents(cost.shipping)} />}
          {cost.returnShipping > 0 && <Amount label="Portes das devoluções" value={formatCents(cost.returnShipping)} />}
          {cost.refunds > 0 && <Amount label="Reembolsos do fornecedor" value={`− ${formatCents(cost.refunds)}`} />}
          {isClosed ? (
            <Amount label="Prejuízo" value={formatCents(cost.total)} isStrong />
          ) : (
            finalPrice !== undefined && profit !== null && (
              <>
                <Amount label="Valor final" value={formatCents(finalPrice)} />
                <Amount label="Lucro" value={formatCents(profit)} isStrong />
              </>
            )
          )}
        </dl>
        {isClosed && cost.total !== 0 && <p className="text-muted-foreground text-xs">{lossBreakdown(cost)}</p>}
      </div>
      {claimRows.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-sm font-medium">Reclamações</h3>
          <dl className="space-y-1">
            <Rows rows={claimRows} />
          </dl>
          {claimsCost !== 0 && <p className="text-muted-foreground text-xs">{claimCostText(claimsCost)}. Conta à parte, em Garantias e reclamações.</p>}
        </div>
      )}
    </OwnerOnly>
  );
}

function durationText(ms: number): string {
  const minutes = Math.trunc(ms / 60_000);
  if (minutes >= 1_440) return counted(Math.trunc(minutes / 1_440), 'dia', 'dias');
  if (minutes >= 60) return `${Math.trunc(minutes / 60)} h`;
  return minutes >= 1 ? `${minutes} min` : 'menos de 1 min';
}

/** Every change of state and how long each one lasted (RF-TECH-10). */
function History({ order }: { order: TechWorkOrder }) {
  return (
    <Section title="Histórico">
      <ol className="space-y-3 border-l pl-4">
        {historyOf(order).map(({ status, at, note, lastedMs }, i) => (
          <li key={`${at}${i}`} className="relative text-sm">
            <span aria-hidden className={`absolute top-1.5 -left-[1.3rem] size-2 rounded-full ${i === 0 ? 'bg-module' : 'bg-muted-foreground'}`} />
            <span className="block font-medium">{STATUS_LABELS[status]}</span>
            <span className="text-muted-foreground block text-xs">
              {formatInstant(new Date(at))}
              {lastedMs !== undefined && ` · ${durationText(lastedMs)}`}
            </span>
            {note && <span className="block text-xs break-words">{note}</span>}
          </li>
        ))}
      </ol>
    </Section>
  );
}
