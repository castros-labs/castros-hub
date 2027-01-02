import { useNavigate } from '@tanstack/react-router';
import { ArrowUpDown } from 'lucide-react';
import { useId, useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Section } from '../../../components/Section.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechPriceBookEntry, TechPricing } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { mergeEntries } from '../../../domain/tech/priceBook.ts';
import { activeShops } from '../../../domain/tech/pricing.ts';
import { mergePrices } from '../data/priceWrites.ts';
import { Amount, selectClass } from '../parts.tsx';
import { priceSearch } from '../search.ts';
import { errorText } from '../status/errors.ts';

type Entry = Doc<TechPriceBookEntry>;

const titleOf = ({ value: { description, model } }: Entry) => `${description} · ${model}`;

/** Two parts that are the same one, written in two ways (RF-TECH-68). `others` are of the same kind of device. */
export function MergeSection({ entry, others, pricing, isDirty }: { entry: Entry; others: readonly Entry[]; pricing: TechPricing; isDirty: boolean }) {
  const online = useOnline();
  const navigate = useNavigate();
  const id = useId();
  const { attempt, isBusy, error, isHere } = useAttempt(errorText);
  const [chosen, setChosen] = useState('');
  const [isAsking, setAsking] = useState(false);
  const other = others.find((each) => each.id === chosen);
  const isSameType = ({ value }: Entry) => value.partType === entry.value.partType;
  const groups = [
    ['O mesmo tipo de peça', others.filter(isSameType)],
    ['Outros tipos', others.filter((each) => !isSameType(each))],
  ] as const;

  const merge = (keep: Entry, drop: Entry) =>
    void attempt(async () => {
      await mergePrices(drop.id, keep.id);
      showNotice('Peças juntadas');
      setChosen('');
      if (isHere.current && keep.id !== entry.id) await navigate({ to: '/tech/precos/ver', search: priceSearch({ peca: keep.id }), replace: true });
    });

  return (
    <Section title="Juntar com outra">
      <p className="text-muted-foreground text-sm">Para a mesma peça escrita de duas maneiras.</p>
      {others.length === 0 ? (
        <p className="text-sm">Não há outra peça desta categoria.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="sr-only">
            Outra peça
          </label>
          <select id={id} value={chosen} disabled={isBusy} onChange={(e) => setChosen(e.target.value)} className={`${selectClass} max-w-full flex-1`}>
            <option value="">Escolher…</option>
            {groups.map(
              ([label, some]) =>
                some.length > 0 && (
                  <optgroup key={label} label={label}>
                    {some.map((each) => (
                      <option key={each.id} value={each.id}>
                        {titleOf(each)}
                      </option>
                    ))}
                  </optgroup>
                ),
            )}
          </select>
          <Button variant="outline" disabled={!online || isBusy || isDirty || !other} onClick={() => setAsking(true)}>
            {isBusy ? 'A juntar…' : 'Juntar…'}
          </Button>
        </div>
      )}
      {isDirty && <p className="text-sm">Guarde primeiro os preços desta página.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {online ? error : 'Sem ligação. O Hub só guarda com ligação.'}
      </p>
      {isAsking && other && <MergeDialog one={entry} other={other} pricing={pricing} onClose={() => setAsking(false)} onMerge={merge} />}
    </Section>
  );
}

/** What a merge leaves, before it is done: there is no way back. */
function MergeDialog({ one, other, pricing, onClose, onMerge }: { one: Entry; other: Entry; pricing: TechPricing; onClose: () => void; onMerge: (keep: Entry, drop: Entry) => void }) {
  const [isSwapped, setSwapped] = useState(false);
  const [keep, drop] = isSwapped ? [other, one] : [one, other];
  const after = mergeEntries(keep.value, drop.value);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Juntar as duas peças?"
      description="Não é possível desfazer."
      confirmLabel="Juntar"
      destructive
      onConfirm={() => onMerge(keep, drop)}
    >
      <dl className="space-y-3 rounded-lg border p-4 text-sm">
        {(
          [
            ['Fica', keep],
            ['Desaparece', drop],
          ] as const
        ).map(([label, entry]) => (
          <div key={label}>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="font-medium break-words">{titleOf(entry)}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1">
        <h3 className="text-sm font-medium">Como fica</h3>
        <dl className="space-y-1">
          <Amount label="Último custo" value={formatCents(after.lastCostCents)} />
          {after.lastClientUnitCents !== undefined && <Amount label="Último preço ao cliente" value={formatCents(after.lastClientUnitCents)} />}
          {activeShops(pricing).map(({ id, name }) => {
            const price = after.competitors?.[id];
            return <Amount key={id} label={name} value={price ? `${formatCents(price.priceCents)} · ${formatDate(price.observedOn)}` : 'Sem preço'} />;
          })}
          <Amount label="Reparações orçamentadas" value={String(after.quotedIn.length)} />
          <Amount label="Comparar com as lojas" value={after.comparable ? 'Sim' : 'Não'} />
        </dl>
      </div>
      <p className="text-sm">O histórico das duas fica junto. Se um orçamento voltar a usar o nome da que desaparece, ela volta a aparecer.</p>
      <Button variant="outline" size="sm" onClick={() => setSwapped(!isSwapped)}>
        <ArrowUpDown aria-hidden />
        Trocar a que fica
      </Button>
    </ConfirmDialog>
  );
}
