import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import type { TechPricing, TechQuote, TechQuoteChannel, TechQuoteComparison, TechQuoteInternal, TechWorkOrder } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { ratio, sum } from '../../../domain/shared/money.ts';
import { canIssue } from '../../../domain/tech/quotes.ts';
import { isPending } from '../../../domain/tech/status.ts';
import { Amount } from '../parts.tsx';
import { quoteMessage, whatsAppHref } from '../quote/message.ts';
import { quoteHref } from '../search.ts';
import { percent, quoteAction } from '../texts.tsx';

const CHANNEL_LABELS: Record<TechQuoteChannel, string> = { whatsapp: 'WhatsApp', call: 'Chamada', inPerson: 'Presencial' };

/** The quote as the client sees it (RF-TECH-66): `TechQuote` has no cost, margin or shop to show. */
export function ClientQuote({ quote: { lines, shippingCents, laborCents, totalCents } }: { quote: TechQuote }) {
  return (
    <dl className="space-y-1">
      {lines.map((line) => (
        <Amount
          key={line.partId}
          label={line.quantity === 1 ? line.description : `${line.quantity} × ${line.description}`}
          value={line.isGift ? 'Oferta' : formatCents(line.clientUnitCents * line.quantity)}
        />
      ))}
      {shippingCents > 0 && <Amount label="Portes" value={formatCents(shippingCents)} />}
      <Amount label={laborCents < 0 ? 'Desconto' : 'Mão de obra'} value={formatCents(laborCents)} />
      <Amount label="Total" value={formatCents(totalCents)} isStrong />
    </dl>
  );
}

/** The last quote sent, and what opens the quote window. */
export function QuoteSection({ id, order, phone }: { id: string; order: TechWorkOrder; phone: string | undefined }) {
  const { quote, previousQuote, status } = order;
  // The first quote already is the next step of a diagnosis, at the top of the page.
  const isOffered = canIssue(order) && (quote !== undefined || status !== 'diagnosing');
  if (!quote && !isOffered) return null;
  return (
    <Section title="Orçamento">
      {quote && (
        <>
          <ClientQuote quote={quote} />
          <p className="text-muted-foreground text-xs">
            Enviado a {formatDate(quote.sentOn)} · {CHANNEL_LABELS[quote.channel]}
            {quote.approvedOn && ` · aprovado a ${formatDate(quote.approvedOn)}`}
          </p>
        </>
      )}
      {previousQuote && (
        <p className="text-sm">
          O cliente tinha aprovado {formatCents(previousQuote.quote.totalCents)}. Esse orçamento mantém-se se recusar o novo.
        </p>
      )}
      {isOffered && (
        <div className="flex flex-wrap gap-2">
          <HrefLink href={quoteHref(id)} className={buttonClass({ variant: 'outline', size: 'sm' })}>
            {quoteAction(order)}
          </HrefLink>
          {quote && isPending(order) && phone !== undefined && (
            <a href={whatsAppHref(phone, quoteMessage(order, quote))} target="_blank" rel="noreferrer" className={buttonClass({ variant: 'outline', size: 'sm' })}>
              Enviar por WhatsApp
            </a>
          )}
        </div>
      )}
    </Section>
  );
}

function comparisonText({ status, cheapestShopId, competitorTotalCents, ratioBp }: TechQuoteComparison, pricing: TechPricing | undefined): string {
  const shop = pricing?.referenceShops.find(({ id }) => id === cheapestShopId)?.name ?? 'outra loja';
  const share = ratioBp === undefined ? '' : `${percent(ratioBp)} do preço da ${shop}`;
  switch (status) {
    case 'competitive':
      return share;
    case 'close':
      return `${share}, perto do preço dela`;
    case 'aboveCompetitor':
      return `Acima da concorrência: ${shop}${competitorTotalCents === undefined ? '' : `, ${formatCents(competitorTotalCents)}`}`;
    case 'incomplete':
      return 'Sem referência completa';
  }
}

/** What the quote expected, under "Só para si". */
export function QuoteForecast({ quote, internal, pricing }: { quote: TechQuote; internal: TechQuoteInternal; pricing: TechPricing | undefined }) {
  const { partsCostCents: cost, input, profitCents, comparison } = internal;
  const margin = sum(quote.lines.map((line) => line.clientUnitCents * line.quantity)) - cost;
  return (
    <div className="space-y-1">
      <h3 className="text-sm font-medium">Previsto no orçamento</h3>
      <dl className="space-y-1">
        <Amount label="Custo das peças" value={formatCents(cost)} />
        {input.shippingCostCents > 0 && <Amount label="Custo dos portes" value={formatCents(input.shippingCostCents)} />}
        <Amount label="Margem nas peças" value={`${formatCents(margin)}${cost > 0 ? ` · ${percent(ratio(margin, 10_000, cost))}` : ''}`} />
        <Amount label="Lucro previsto" value={formatCents(profitCents)} />
        {comparison && <Amount label="Concorrência" value={comparisonText(comparison, pricing)} />}
      </dl>
    </div>
  );
}
