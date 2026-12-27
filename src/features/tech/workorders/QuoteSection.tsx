import { Section } from '../../../components/Section.tsx';
import type { TechPricing, TechQuote, TechQuoteChannel, TechQuoteComparison, TechQuoteInternal, TechWorkOrder } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { ratio, sum } from '../../../domain/shared/money.ts';
import { Amount } from '../parts.tsx';
import { percent } from '../texts.tsx';

const CHANNEL_LABELS: Record<TechQuoteChannel, string> = { whatsapp: 'WhatsApp', call: 'Chamada', inPerson: 'Presencial' };

/** The quote as the client sees it (RF-TECH-66): `TechQuote` has no cost, margin or shop to show. */
export function QuoteSection({ order: { quote, previousQuote, quoteDraft } }: { order: TechWorkOrder }) {
  if (!quote) {
    return quoteDraft ? (
      <Section title="Orçamento">
        <p className="text-sm">Há um orçamento por acabar na app.</p>
      </Section>
    ) : null;
  }
  return (
    <Section title="Orçamento">
      <dl className="space-y-1">
        {quote.lines.map((line) => (
          <Amount
            key={line.partId}
            label={line.quantity === 1 ? line.description : `${line.quantity} × ${line.description}`}
            value={line.isGift ? 'Oferta' : formatCents(line.clientUnitCents * line.quantity)}
          />
        ))}
        {quote.shippingCents > 0 && <Amount label="Portes" value={formatCents(quote.shippingCents)} />}
        <Amount label={quote.laborCents < 0 ? 'Desconto' : 'Mão de obra'} value={formatCents(quote.laborCents)} />
        <Amount label="Total" value={formatCents(quote.totalCents)} isStrong />
      </dl>
      <p className="text-muted-foreground text-xs">
        Enviado a {formatDate(quote.sentOn)} · {CHANNEL_LABELS[quote.channel]}
        {quote.approvedOn && ` · aprovado a ${formatDate(quote.approvedOn)}`}
      </p>
      {previousQuote && (
        <p className="text-sm">
          O cliente tinha aprovado {formatCents(previousQuote.quote.totalCents)}. Esse orçamento mantém-se se recusar o novo.
        </p>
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
