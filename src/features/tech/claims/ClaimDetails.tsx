import { cn } from '../../../components/cn.ts';
import type { TechAlerts, TechClaim, TechClaimRefund } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { daysBetween } from '../../../domain/shared/dates.ts';
import { isStalledClaim } from '../../../domain/tech/alerts.ts';
import { isOpenClaim, lastStepOn } from '../../../domain/tech/claims.ts';
import { Field, Outside, Tracking } from '../parts.tsx';
import { CLAIM_LABELS, daysAgo } from '../texts.tsx';

/** "parada há 16 dias", or since when nothing happened. */
export function ClaimAge({ claim, today, days }: { claim: TechClaim; today: string; days: TechAlerts }) {
  const isStalled = isStalledClaim(claim, today, days);
  const ago = daysAgo(daysBetween(lastStepOn(claim), today));
  return <span className={cn(isStalled && 'text-destructive font-semibold')}>{isStalled ? `parada ${ago}` : ago}</span>;
}

const WAITING = 'por enviar, no telemóvel';

function refundText({ state, receivedOn }: TechClaimRefund): string {
  if (state === 'none') return 'Sem reembolso';
  return state === 'expected' ? 'Por receber' : `Recebido${receivedOn ? ` a ${formatDate(receivedOn)}` : ''}`;
}

/** One claim to a supplier (RF-TECH-79, 83, 84). Its money is under "Só para si". */
export function ClaimDetails({ claim, today, days }: { claim: TechClaim; today: string; days: TechAlerts }) {
  const { shipment, replacement, partRefund, shippingRefund, proof } = claim;
  const videos = Object.entries(claim.videos).sort(([, a], [, b]) => a.addedAt.localeCompare(b.addedAt));
  return (
    <div className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div>
        <h3 className="text-sm font-medium break-words">{claim.partName}</h3>
        <p className="text-sm">
          {CLAIM_LABELS[claim.status]} · <ClaimAge claim={claim} today={today} days={days} />
          {!isOpenClaim(claim) && ' · resolvida'}
        </p>
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">
        <Field label="Fornecedor">{claim.supplierName}</Field>
        <Field label="Aberta">{formatDate(claim.openedOn)}</Field>
        <Field label="Garantia">
          {claim.warrantyUntil === undefined
            ? 'Sem garantia registada'
            : `${claim.isException ? 'Terminou a' : 'Até'} ${formatDate(claim.warrantyUntil)}`}
        </Field>
        <Field label="RMA">{claim.rmaNumber ?? (claim.rmaOpenedOn && 'Sem número')}</Field>
        <Field label="Avaria">{claim.description}</Field>
        <Field label="Instruções do fornecedor">{claim.instructions}</Field>
        {shipment && (
          <Field label="Envio">
            {[`Enviada a ${formatDate(shipment.shippedOn)}`, shipment.carrier].filter(Boolean).join(' · ')}
            {shipment.trackingNumber && (
              <span className="block break-all">
                <Tracking text={shipment.trackingNumber} label="Seguir envio" />
              </span>
            )}
          </Field>
        )}
        <Field label="Resposta">{claim.resolvedOn && formatDate(claim.resolvedOn)}</Field>
        {replacement && (
          <Field label="Peça de substituição">
            Chegou a {formatDate(replacement.receivedOn)}, {replacement.partId === undefined ? 'guardada no stock' : 'usada na reparação'}
          </Field>
        )}
        {partRefund && <Field label="Reembolso da peça">{refundText(partRefund)}</Field>}
        {shippingRefund && <Field label="Reembolso dos portes">{refundText(shippingRefund)}</Field>}
        <Field label="Ficheiros">
          {(videos.length > 0 || proof) && (
            <span className="flex flex-col items-start">
              {videos.map(([id, { file }], i) => (
                <span key={id}>
                  {file ? <Outside href={file.webViewLink}>Vídeo {i + 1}</Outside> : `Vídeo ${i + 1}: ${WAITING}`}
                </span>
              ))}
              {proof && <span>{proof.file ? <Outside href={proof.file.webViewLink}>Prova do envio</Outside> : `Prova do envio: ${WAITING}`}</span>}
            </span>
          )}
        </Field>
      </dl>
    </div>
  );
}

/** Its money, only for the owner. */
export function claimMoneyRows({ shipment, partRefund, shippingRefund }: TechClaim): [string, string][] {
  const refund = (label: string, value: TechClaimRefund | undefined): [string, string][] =>
    value && value.state !== 'none' ? [[label, `${formatCents(value.amountCents)}${value.state === 'expected' ? ' por receber' : ''}`]] : [];
  return [
    ...(shipment && shipment.shippingCents > 0 ? [['Portes da reclamação', formatCents(shipment.shippingCents)] satisfies [string, string]] : []),
    ...refund('Reembolso da peça', partRefund),
    ...refund('Reembolso dos portes', shippingRefund),
  ];
}
