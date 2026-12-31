import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '../../../components/cn.ts';
import { AmountField, Check, Choice, control, Field, Select, TextField } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { TechPartTypeSchema, type DeviceCategory, type TechPart, type TechPartType, type TechPriceBookEntry, type TechPricing, type TechReferenceShop } from '../../../contracts/index.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { isOfModel, isStale, shopsToAsk } from '../../../domain/tech/priceBook.ts';
import { activeShops, type PricedLine } from '../../../domain/tech/pricing.ts';
import { PART_LABELS } from '../texts.tsx';
import {
  afterDescription,
  afterModel,
  changeCost,
  changeType,
  chooseMargin,
  fromEntry,
  fromStock,
  hasErrors,
  shopPriceOf,
  type LineErrors,
  type LineText,
  type Origin,
  type ShopText,
  type Update,
} from './form.ts';
import { StockNote, StockPicker } from './StockPicker.tsx';

const SUGGESTED = 6;

const TYPES = TechPartTypeSchema.options.map((id) => ({ id, value: { name: PART_LABELS[id] } }));
const ORIGINS: readonly (readonly [Origin, string])[] = [
  ['toBuy', 'Por comprar'],
  ['stock', 'Do stock'],
  ['inHand', 'Já a tenho'],
];
const MARGINS = [
  { id: 'percent', value: { name: 'Percentagem sobre o custo' } },
  { id: 'amount', value: { name: 'Valor sobre o custo' } },
  { id: 'price', value: { name: 'Preço exato' } },
];

/** What every part of the quote needs to know. */
export type QuoteContext = { category: DeviceCategory; pricing: TechPricing; book: Docs<TechPriceBookEntry>; today: string };

type Props = QuoteContext & {
  line: LineText;
  /** Undefined while something is missing. */
  priced: PricedLine | undefined;
  errors: LineErrors;
  /** After the first attempt to save or send. */
  showsErrors: boolean;
  isOpen: boolean;
  /** Added in this visit: it can start from a part already used. */
  isNew: boolean;
  /** What it became after an earlier quote. */
  part: { purchased?: TechPart; taken?: TechPart; state?: TechPart['state'] };
  /** The parts that can carry the cost of a gift. */
  hosts: readonly LineText[];
  onToggle: () => void;
  onChange: (update: Update) => void;
  onRemove: () => void;
};

/** One part of the quote: closed it is a line, open it is its form (RF-TECH-21, 24, 62, 63, 65, 69). */
export function LineCard(props: Props) {
  const { line, isOpen, onToggle, onRemove, errors, showsErrors, priced } = props;
  const id = useId();
  const isWrong = hasErrors(errors);
  return (
    <li className="rounded-md border">
      <h3>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={onToggle}
          className="hover:bg-accent focus-visible:ring-ring/50 flex w-full items-start gap-2 rounded-md px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px]"
        >
          <ChevronDown aria-hidden className={cn('text-muted-foreground mt-0.5 size-4 shrink-0', !isOpen && '-rotate-90')} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap justify-between gap-x-4">
              <span className="min-w-0 font-medium break-words">
                {Number(line.quantity) > 1 && `${line.quantity} × `}
                {line.description.trim() || 'Nova peça'}
              </span>
              {priced && <span className="tabular-nums">{line.isGift ? 'Oferta' : formatCents(priced.clientUnit * priced.input.quantity)}</span>}
            </span>
            {isWrong ? (
              <span className={cn('block text-xs', showsErrors ? 'text-destructive' : 'text-muted-foreground')}>Por completar: ainda não conta no total</span>
            ) : (
              !isOpen && <span className="text-muted-foreground block text-xs">{notesOf(props).join(' · ')}</span>
            )}
          </span>
        </button>
      </h3>
      <div id={id} hidden={!isOpen}>
        {isOpen && (
          <div className="space-y-4 border-t p-3">
            <LineFields {...props} errors={showsErrors ? errors : { shops: {} }} />
            <Button variant="ghost" size="sm" onClick={onRemove}>
              Tirar do orçamento
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

function notesOf({ line, priced, part: { state = 'planned' }, today, pricing }: Props): string[] {
  const where = state === 'ordered' ? 'Já encomendada' : line.origin === 'stock' ? 'Do stock' : state !== 'planned' || line.origin === 'inHand' ? 'Já a tenho' : 'Por comprar';
  const competitors = priced?.input.competitors ?? {};
  const toAsk = line.comparable && !line.isGift ? shopsToAsk(competitors, today, pricing) : [];
  return [where, ...toAsk.map(({ id, name }) => (competitors[id] ? `${name}: preço desatualizado` : `falta o preço da ${name}`))];
}

function LineFields({ line, priced, errors, isNew, part, hosts, category, pricing, book, today, onChange }: Props) {
  const [isPicking, setPicking] = useState(false);
  const typeField = useRef<HTMLDivElement>(null);
  const isEmpty = line.type === '';
  // A part just added is typed right away.
  useEffect(() => {
    if (isNew && isEmpty) typeField.current?.querySelector('select')?.focus();
  }, [isNew, isEmpty]);
  const { purchased, taken } = part;
  const set = (next: Partial<LineText>) => onChange((now) => ({ ...now, ...next }));
  const suggestions = isNew ? book.list.filter(({ value }) => isOfModel(value, category, line.model) && (line.type === '' || value.partType === line.type)).slice(0, SUGGESTED) : [];
  return (
    <>
      {suggestions.length > 0 && (
        <div className="space-y-1">
          <p className="text-sm font-medium">Já usadas neste modelo</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map(({ id, value }) => (
              <Button key={id} variant="outline" size="sm" className="h-auto min-h-8 max-w-full whitespace-normal" onClick={() => onChange((now) => fromEntry(now, id, value, pricing))}>
                {value.description}
              </Button>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div ref={typeField}>
          <Field label="Tipo de peça" error={errors.type}>
            {(aria) => <Select {...aria} value={line.type} options={TYPES} onChange={(type) => type && onChange((now) => changeType(now, type as TechPartType, category, book.find))} />}
          </Field>
        </div>
        <div onBlur={() => onChange((now) => afterModel(now, category, book.find))}>
          <TextField label="Modelo do equipamento" value={line.model} maxLength={120} error={errors.model} onChange={(model) => set({ model })} />
        </div>
        <div className="sm:col-span-2" onBlur={() => onChange((now) => afterDescription(now, category, book.find))}>
          <TextField label="Descrição" value={line.description} maxLength={80} hint="O cliente vê este texto." error={errors.description} onChange={(description) => set({ description })} />
        </div>
      </div>
      {!purchased && (
        <div className="space-y-2">
          <Choice<Origin>
            label="Origem"
            isTitled
            options={ORIGINS}
            value={line.origin}
            onChange={(origin) => (origin === 'stock' ? setPicking(true) : set({ origin, stockItemId: undefined }))}
          />
          {line.origin === 'stock' && (
            <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
              Escolher outra do stock
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {purchased || line.origin === 'stock' ? (
          <div className="space-y-1 text-sm">
            <p className="font-medium">Custo de cada uma: {line.cost} €</p>
            <p className="text-muted-foreground">
              {purchased ? 'Já foi comprada: o custo é o da compra. Corrige-se na reparação, na app.' : <StockNote line={line} taken={taken} />}
            </p>
          </div>
        ) : (
          <AmountField label="Custo de cada uma" value={line.cost} hint="Só para si. Trazida pelo cliente: 0." error={errors.cost} onChange={(cost) => onChange((now) => changeCost(now, cost))} />
        )}
        <TextField label="Quantidade" value={line.quantity} maxLength={2} inputMode="numeric" error={errors.quantity} onChange={(quantity) => set({ quantity })} />
      </div>
      <Check label="Oferta" hint="O cliente vê «Oferta», a 0 €." checked={line.isGift} onChange={(isGift) => set({ isGift })} />
      {line.isGift ? (
        hosts.length === 0 ? (
          <p className="text-sm">Sem outra peça, o custo da oferta sai do seu lucro.</p>
        ) : (
          <Field label="O custo passa para">
            {(aria) => (
              <Select
                {...aria}
                empty="A peça mais cara"
                value={hosts.some(({ id }) => id === line.hostId) ? line.hostId : ''}
                options={hosts.map(({ id, description }) => ({ id, value: { name: description.trim() || 'Nova peça' } }))}
                onChange={(hostId) => set({ hostId })}
              />
            )}
          </Field>
        )
      ) : (
        <>
          <MarginFields line={line} error={errors.margin} pricing={pricing} onChange={(margin) => set({ margin })} />
          {priced && <p className="text-sm font-medium">Preço ao cliente: {formatCents(priced.clientUnit)} cada uma</p>}
          <Check
            label="Comparar com as lojas"
            hint="Desligue nas peças que o serviço delas já inclui, como adesivos."
            checked={line.comparable}
            onChange={(comparable) => set({ comparable })}
          />
          {line.comparable && (
            <div className="grid gap-4 sm:grid-cols-2">
              {activeShops(pricing).map((shop) => (
                <ShopField
                  key={shop.id}
                  shop={shop}
                  value={line.shops[shop.id] ?? { text: '' }}
                  error={errors.shops[shop.id]}
                  pricing={pricing}
                  today={today}
                  onChange={(text) => onChange((now) => ({ ...now, shops: { ...now.shops, [shop.id]: text } }))}
                />
              ))}
            </div>
          )}
        </>
      )}
      <StockPicker
        open={isPicking}
        model={line.model}
        onClose={() => setPicking(false)}
        onPick={(id, item) => {
          setPicking(false);
          onChange((now) => fromStock(now, id, item, category, book.find));
        }}
      />
    </>
  );
}

/** Automatic, by hand, or a profile of the settings. */
function MarginFields({ line: { margin }, error, pricing, onChange }: { line: LineText; error: string | undefined; pricing: TechPricing; onChange: (margin: LineText['margin']) => void }) {
  const { marginProfiles } = pricing;
  const { choice, text, kept } = margin;
  const field = { value: text, error, onChange: (next: string) => onChange({ ...margin, text: next }) };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Margem">
        {(aria) => (
          <Select
            {...aria}
            empty="Automática"
            value={choice}
            options={[...MARGINS, ...marginProfiles.map(({ id, name }) => ({ id: `p:${id}`, value: { name } }))]}
            onChange={(next) => onChange(chooseMargin(next, marginProfiles))}
          />
        )}
      </Field>
      {choice === 'percent' && (
        <Field label="Percentagem" error={error}>
          {(aria) => (
            <span className="relative block">
              <input {...aria} value={text} onChange={(e) => field.onChange(e.target.value)} inputMode="decimal" autoComplete="off" maxLength={8} className={cn(control, 'pr-8 tabular-nums')} />
              <span aria-hidden className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center">
                %
              </span>
            </span>
          )}
        </Field>
      )}
      {!kept && choice === 'amount' && <AmountField label="Valor a somar" {...field} />}
      {!kept && choice === 'price' && <AmountField label="Preço de cada uma" {...field} />}
    </div>
  );
}

/** Price of the whole service in a shop. Always optional. A new one, or an old one confirmed, is of today. */
function ShopField({
  shop,
  value,
  error,
  pricing,
  today,
  onChange,
}: {
  shop: TechReferenceShop;
  value: ShopText;
  error: string | undefined;
  pricing: TechPricing;
  today: string;
  onChange: (value: ShopText) => void;
}) {
  const price = shopPriceOf(value, today);
  const isOld = price !== undefined && isStale(price, today, pricing);
  return (
    <div className="space-y-2">
      <AmountField
        label={`Preço na ${shop.name} (opcional)`}
        value={value.text}
        error={error}
        hint={price ? `${isOld ? 'Desatualizado: visto' : 'Visto'} a ${formatDate(price.observedOn)}` : 'Serviço completo, com mão de obra'}
        onChange={(text) => onChange({ seen: value.seen, text })}
      />
      {isOld && (
        <Button variant="outline" size="sm" onClick={() => onChange({ ...value, isConfirmed: true })}>
          Continua a ser este
        </Button>
      )}
    </div>
  );
}
