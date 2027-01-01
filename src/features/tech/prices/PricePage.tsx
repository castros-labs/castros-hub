import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Check } from '../../../components/fields.tsx';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { showNotice } from '../../../components/notice.tsx';
import { Section } from '../../../components/Section.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechPriceBookEntry, TechPricing } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { arrival, useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { activeShops, DEFAULT_PRICING } from '../../../domain/tech/pricing.ts';
import { deviceName, numberOf } from '../../../domain/tech/workOrders.ts';
import { savePrices } from '../data/priceWrites.ts';
import { priceBook, settings, workOrders } from '../data/tech.ts';
import { useMore } from '../hooks.ts';
import { Amount, BackLink, Missing, More, Waiting } from '../parts.tsx';
import { orderHref, pricesHref } from '../search.ts';
import { ShopField } from '../ShopField.tsx';
import { errorText, isOutdated } from '../status/errors.ts';
import { CATEGORY_LABELS, COMPARISON_LABELS, PART_LABELS, STATUS_LABELS } from '../texts.tsx';
import { changesOf, editOf, errorsOf, withShop, type PriceEdit } from './edit.ts';
import { LeaveGuard } from './LeaveGuard.tsx';
import { MergeSection } from './MergeSection.tsx';
import { PriceHistory } from './PriceHistory.tsx';

export const Route = createLazyRoute('/tech/precos/ver')({ component: PricePage });

/** A part of the price book (RF-TECH-68). Only for the owner. */
function PricePage() {
  const { peca: id = '' } = Route.useSearch();
  const { data, failed } = useLive(priceBook);
  const chosen = useLive(settings);
  const entry = data?.find(id);
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <BackLink href={pricesHref()}>Preços de referência</BackLink>
      {data === undefined || chosen.data === undefined ? (
        <Waiting failed={failed || chosen.failed} />
      ) : entry ? (
        <PriceDetail
          key={id}
          id={id}
          entry={entry}
          others={data.list.filter((other) => other.id !== id && other.value.deviceCategory === entry.deviceCategory)}
          pricing={chosen.data?.pricing ?? DEFAULT_PRICING}
        />
      ) : (
        <Missing what="Esta peça" invalid={data.invalid} />
      )}
    </div>
  );
}

function PriceDetail({ id, entry, others, pricing }: { id: string; entry: TechPriceBookEntry; others: Parameters<typeof MergeSection>[0]['others']; pricing: TechPricing }) {
  const today = useToday();
  /** Undefined until something is typed: until then it shows what is stored. */
  const [edit, setEdit] = useState<PriceEdit>();
  const isDirty = edit !== undefined && changesOf(edit, today) !== undefined;
  const { description, model, partType, deviceCategory, lastCostCents, lastClientUnitCents, lastQuotedOn, lastStatus } = entry;
  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{description}</h1>
        <p className="text-muted-foreground text-sm break-words">{[model, PART_LABELS[partType], CATEGORY_LABELS[deviceCategory]].join(' · ')}</p>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Section title="Último orçamento">
            <dl className="space-y-1.5">
              <Amount label="Data" value={formatDate(lastQuotedOn)} />
              <Amount label="Custo" value={formatCents(lastCostCents)} />
              {lastClientUnitCents !== undefined && <Amount label="Preço ao cliente" value={formatCents(lastClientUnitCents)} />}
              {lastStatus && <Amount label="Face às lojas" value={COMPARISON_LABELS[lastStatus]} />}
            </dl>
          </Section>
          <Shops id={id} edit={edit ?? editOf(entry)} isDirty={isDirty} pricing={pricing} today={today} onEdit={setEdit} />
        </div>
        <div className="min-w-0 space-y-4">
          <PriceHistory id={id} pricing={pricing} />
          <Orders ids={entry.quotedIn} />
          <MergeSection entry={{ id, value: entry }} others={others} pricing={pricing} isDirty={isDirty} />
        </div>
      </div>
      <LeaveGuard isDirty={isDirty} />
    </>
  );
}

function Shops({ id, edit, isDirty, pricing, today, onEdit }: { id: string; edit: PriceEdit; isDirty: boolean; pricing: TechPricing; today: string; onEdit: (edit: PriceEdit | undefined) => void }) {
  const online = useOnline();
  const { attempt, isBusy, error, clear } = useAttempt(errorText);
  const errors = errorsOf(edit);
  const changes = changesOf(edit, today);
  const shops = activeShops(pricing);
  const change = (next: PriceEdit) => {
    clear();
    onEdit(next);
  };
  const save = () => {
    if (!changes || !online || Object.keys(errors).length > 0) return;
    void attempt(async () => {
      const after = await savePrices(id, edit.shown, changes);
      await arrival(priceBook, (docs) => stable(docs.find(id)) === stable(after));
      onEdit(undefined);
      showNotice('Guardado');
    });
  };
  return (
    <Section title="Lojas de referência">
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Check
          label="Comparar com as lojas"
          hint="Desligue nas peças que o serviço delas já inclui, como adesivos."
          checked={edit.comparable}
          disabled={isBusy}
          onChange={(comparable) => change({ ...edit, comparable })}
        />
        {shops.length === 0 && <p className="text-sm">Não há lojas ativas nas Definições da Tech.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {shops.map((shop) => (
            <ShopField
              key={shop.id}
              shop={shop}
              value={edit.shops[shop.id] ?? { text: '' }}
              error={errors[shop.id]}
              pricing={pricing}
              today={today}
              onChange={(text) => change(withShop(edit, shop.id, text))}
            />
          ))}
        </div>
        <p role="alert" className="text-destructive text-sm empty:hidden">
          {online ? error : 'Sem ligação. O Hub só guarda com ligação.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={!online || isBusy || !isDirty}>
            {isBusy ? 'A guardar…' : 'Guardar'}
          </Button>
          {isDirty && !isBusy && (
            <Button
              variant="ghost"
              onClick={() => {
                clear();
                onEdit(undefined);
              }}
            >
              {isOutdated(error) ? 'Ver como ficou' : 'Repor'}
            </Button>
          )}
        </div>
      </form>
    </Section>
  );
}

/** The repairs with this part in a quote, the newest first. */
function Orders({ ids }: { ids: readonly string[] }) {
  const { data, failed } = useLive(workOrders);
  const { limit, more } = useMore();
  const quoted = new Set(ids);
  const found = data?.list.filter(({ id }) => quoted.has(id)) ?? [];
  return (
    <Section title={`Reparações orçamentadas${data ? ` · ${found.length}` : ''}`}>
      {!data ? (
        <Waiting failed={failed} />
      ) : found.length === 0 ? (
        <p className="text-muted-foreground text-sm">As reparações desta peça já foram eliminadas.</p>
      ) : (
        <ul className="divide-y text-sm">
          {found.slice(0, limit).map(({ id, value }) => (
            <li key={id}>
              <HrefLink href={orderHref(id)} className="hover:bg-accent focus-visible:ring-ring/50 block rounded-sm py-1.5 outline-none focus-visible:ring-[3px]">
                <span className="block font-medium">{numberOf(value)}</span>
                <span className="text-muted-foreground block text-xs break-words">
                  {deviceName(value.deviceSnapshot)} · {STATUS_LABELS[value.status]}
                </span>
              </HrefLink>
            </li>
          ))}
        </ul>
      )}
      {found.length > limit && <More left={found.length - limit} onMore={more} />}
    </Section>
  );
}
