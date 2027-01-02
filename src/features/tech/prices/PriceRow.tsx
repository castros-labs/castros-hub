import { useId } from 'react';
import { cn } from '../../../components/cn.ts';
import { control } from '../../../components/fields.tsx';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechPriceBookEntry, TechPricing, TechReferenceShop } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { isStale } from '../../../domain/tech/priceBook.ts';
import { activeShops } from '../../../domain/tech/pricing.ts';
import { priceHref } from '../search.ts';
import { shopPriceOf, type ShopText } from '../shopPrices.ts';
import { COMPARISON_LABELS } from '../texts.tsx';
import { errorsOf, type PriceEdit } from './edit.ts';

/** One line on a large screen, a card on a small one. */
const grid = 'grid grid-cols-2 gap-x-4 gap-y-2 px-4 py-2.5 text-sm md:grid-cols-(--columns)';

export const columnsOf = (shops: number) => ({ '--columns': `minmax(10rem,2fr) 5.5rem 5.5rem repeat(${shops}, minmax(7.5rem,1fr)) minmax(7.5rem,1fr)` });

export function PriceHead({ shops }: { shops: readonly TechReferenceShop[] }) {
  return (
    <div aria-hidden className={cn(grid, 'text-muted-foreground hidden border-b text-xs md:grid')}>
      {['Peça', 'Último custo', 'Ao cliente', ...shops.map(({ name }) => name), 'Último orçamento'].map((title, i) => (
        <span key={i} className="min-w-0 break-words">
          {title}
        </span>
      ))}
    </div>
  );
}

type Props = { id: string; entry: TechPriceBookEntry; pricing: TechPricing; today: string };

export function PriceRow({ id, entry, pricing, today }: Props) {
  return (
    <HrefLink href={priceHref(id)} className="hover:bg-accent focus-visible:ring-ring/50 block outline-none focus-visible:ring-[3px]">
      <span className={grid}>
        <Facts entry={entry} />
        {activeShops(pricing).map((shop) => {
          const price = entry.competitors?.[shop.id];
          return (
            <Cell key={shop.id} label={shop.name}>
              {!entry.comparable ? (
                <span className="text-muted-foreground">Não se compara</span>
              ) : price ? (
                <>
                  <span className="block tabular-nums">{formatCents(price.priceCents)}</span>
                  <Seen on={price.observedOn} isOld={isStale(price, today, pricing)} />
                </>
              ) : (
                <span className="text-muted-foreground">Sem preço</span>
              )}
            </Cell>
          );
        })}
        <LastQuote entry={entry} />
      </span>
    </HrefLink>
  );
}

/** The same line with its prices to type. `failure` is why it was not saved. */
export function PriceEditRow({
  entry,
  pricing,
  today,
  edit,
  isBusy,
  failure,
  onChange,
  onDrop,
}: Props & { edit: PriceEdit; isBusy: boolean; failure: string | undefined; onChange: (shop: string, text: ShopText) => void; onDrop: () => void }) {
  const errors = errorsOf(edit);
  return (
    <div>
      <div className={grid}>
        <Facts entry={entry} />
        {entry.comparable ? (
          activeShops(pricing).map((shop) => (
            <PriceInput
              key={shop.id}
              shop={shop}
              about={`${entry.description}, ${entry.model}`}
              value={edit.shops[shop.id] ?? { text: '' }}
              error={errors[shop.id]}
              pricing={pricing}
              today={today}
              isBusy={isBusy}
              onChange={(text) => onChange(shop.id, text)}
            />
          ))
        ) : (
          activeShops(pricing).map(({ id, name }) => (
            <Cell key={id} label={name}>
              <span className="text-muted-foreground">Não se compara</span>
            </Cell>
          ))
        )}
        <LastQuote entry={entry} />
      </div>
      {failure && (
        <div role="alert" className="flex flex-wrap items-center gap-2 px-4 pb-2.5 text-sm">
          <span className="text-destructive">{failure}</span>
          <Button variant="outline" size="sm" onClick={onDrop}>
            Ver como ficou
          </Button>
        </div>
      )}
    </div>
  );
}

function Facts({ entry }: { entry: TechPriceBookEntry }) {
  return (
    <>
      <span className="col-span-2 min-w-0 md:col-span-1">
        <span className="block font-medium break-words">{entry.description}</span>
        <span className="text-muted-foreground block text-xs break-words">{entry.model}</span>
      </span>
      <Cell label="Último custo">
        <span className="tabular-nums">{formatCents(entry.lastCostCents)}</span>
      </Cell>
      <Cell label="Ao cliente">
        <span className="tabular-nums">{entry.lastClientUnitCents === undefined ? '—' : formatCents(entry.lastClientUnitCents)}</span>
      </Cell>
    </>
  );
}

const LastQuote = ({ entry: { lastQuotedOn, lastStatus } }: { entry: TechPriceBookEntry }) => (
  <Cell label="Último orçamento">
    <span className="block tabular-nums">{formatDate(lastQuotedOn)}</span>
    {lastStatus && <span className={cn('block text-xs', lastStatus === 'aboveCompetitor' ? 'font-medium' : 'text-muted-foreground')}>{COMPARISON_LABELS[lastStatus]}</span>}
  </Cell>
);

const Cell = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <span className="min-w-0 break-words">
    <span className="text-muted-foreground block text-xs md:sr-only">{label}</span>
    {children}
  </span>
);

const Seen = ({ on, isOld }: { on: string; isOld: boolean }) => (
  <span className={cn('block text-xs', !isOld && 'text-muted-foreground')}>
    {isOld ? 'Desatualizado, ' : ''}
    {formatDate(on)}
  </span>
);

function PriceInput({
  shop,
  about,
  value,
  error,
  pricing,
  today,
  isBusy,
  onChange,
}: {
  shop: TechReferenceShop;
  about: string;
  value: ShopText;
  error: string | undefined;
  pricing: TechPricing;
  today: string;
  isBusy: boolean;
  onChange: (value: ShopText) => void;
}) {
  const id = useId();
  const price = shopPriceOf(value, today);
  const isOld = price !== undefined && isStale(price, today, pricing);
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="text-muted-foreground block text-xs md:sr-only">
        {shop.name}
        <span className="sr-only">: {about}</span>
      </label>
      <input
        id={id}
        value={value.text}
        onChange={(e) => onChange({ seen: value.seen, text: e.target.value })}
        disabled={isBusy}
        inputMode="decimal"
        autoComplete="off"
        maxLength={16}
        placeholder="Sem preço"
        aria-invalid={error !== undefined}
        aria-describedby={`${id}-note`}
        // Not under the bars when it gets the focus.
        className={cn(control, 'scroll-mt-44 scroll-mb-24 tabular-nums')}
      />
      <div id={`${id}-note`} className="text-xs">
        {error ? <span className="text-destructive">{error}</span> : price && <Seen on={price.observedOn} isOld={isOld} />}
      </div>
      {isOld && !error && (
        <Button variant="outline" size="sm" disabled={isBusy} className="h-auto min-h-8 w-full px-1 text-xs whitespace-normal" onClick={() => onChange({ ...value, isConfirmed: true })}>
          Continua a ser este
          <span className="sr-only">
            : {shop.name}, {about}
          </span>
        </Button>
      )}
    </div>
  );
}
