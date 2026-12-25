import { createLazyRoute, Link, Navigate } from '@tanstack/react-router';
import { ArrowLeft, X } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Section } from '../../../components/Section.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceCategoryRule } from '../../../contracts/index.ts';
import { formatCents, formatDay, formatMonth } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { cleanName, isActive, MAX_NAME, MAX_NOTES, mergedInto, spentWith } from '../../../domain/finance/entities.ts';
import { isIssuerNif } from '../../../domain/finance/nif.ts';
import { addMonths, dateIn, monthOf } from '../../../domain/shared/dates.ts';
import {
  addNif,
  countTransactions,
  moveNif,
  ownerOfName,
  removeNif,
  saveDetails,
  updateNames,
  type EntityCounts,
  type EntityRef,
} from '../data/entityWrites.ts';
import { categoryRules, entityKey, entityTransactions, paymentMethods } from '../data/finance.ts';
import { counted, InvalidNotice, TYPE_LABELS } from '../texts.tsx';
import { useNames } from '../transactions/names.ts';
import { TransactionRow } from '../transactions/TransactionRow.tsx';
import { NOT_SAVED, useEntities, type EntityDoc } from './entities.ts';
import { EntityStatus, useEntityJob } from './EntityStatus.tsx';
import { MergeDialog } from './MergeDialog.tsx';

export const Route = createLazyRoute('/finance/entidades/$id')({ component: EntityPage });

const input =
  'border-input bg-background focus-visible:ring-ring/50 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] disabled:opacity-60';
const field = `${input} h-10`;

/** Ficha do comerciante (RF-FIN-85…87). */
function EntityPage() {
  const { id } = Route.useParams();
  const { all, active, failed } = useEntities();
  const entity = all?.find(id);
  const stays = all && mergedInto(id, all.find);
  return (
    <div className="space-y-4">
      <Link to="/finance/entidades" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
        <ArrowLeft aria-hidden className="size-4" />
        Entidades
      </Link>
      <EntityStatus />
      {entity && active && isActive(entity) ? (
        <Ficha key={id} entity={{ id, value: entity }} others={active.filter((other) => other.id !== id)} />
      ) : stays !== undefined ? (
        <Navigate to="/finance/entidades/$id" params={{ id: stays }} replace />
      ) : (
        <p className="text-muted-foreground text-sm">{all || failed ? 'Não foi possível abrir esta entidade.' : 'A carregar…'}</p>
      )}
    </div>
  );
}

function Ficha({ entity, others }: { entity: EntityDoc; others: EntityDoc[] }) {
  const { id, value } = entity;
  const navigate = Route.useNavigate();
  const online = useOnline();
  const job = useEntityJob();
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [merging, setMerging] = useState<string | null>(null);
  const [counts, setCounts] = useState<EntityCounts>();
  const canEdit = online && !job && !isBusy;
  const other = others.find((o) => o.id === merging);

  // Counted by the server, and again after a change.
  useEffect(() => {
    if (!canEdit) return;
    let isCurrent = true;
    countTransactions(id, value.name).then(
      (next) => isCurrent && setCounts(next),
      () => undefined,
    );
    return () => {
      isCurrent = false;
    };
  }, [id, value.name, canEdit]);

  const change = async (write: () => Promise<unknown>) => {
    setError('');
    setBusy(true);
    try {
      await write();
      return true;
    } catch {
      setError(NOT_SAVED);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{value.name}</h1>
        {counts && <p className="text-muted-foreground text-sm">{counted(counts.transactions, 'movimento', 'movimentos')}</p>}
      </header>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      {counts !== undefined && counts.oldName > 0 && !job && (
        <div className="bg-card flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4 text-sm">
          <p>{counted(counts.oldName, 'movimento tem', 'movimentos têm')} ainda outro nome.</p>
          <Button variant="outline" size="sm" disabled={!canEdit} onClick={() => void change(() => updateNames(id, value.name))}>
            Atualizar
          </Button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Section title="Ficha">
            {/* Starts again from what is stored when that changes. */}
            <DetailsForm
              key={JSON.stringify([value.name, value.legalName, value.defaultPaymentMethodId, value.notes])}
              entity={entity}
              canEdit={canEdit}
              change={change}
              onMerge={setMerging}
            />
          </Section>
          <Section title="NIF">
            <Nifs entity={entity} canEdit={canEdit} change={change} onMerge={setMerging} />
          </Section>
          <Section title="Regras de categoria">
            <Rules id={id} />
          </Section>
          <Section title="Fundir com outra">
            <MergePicker others={others} canEdit={canEdit} onMerge={setMerging} />
          </Section>
        </div>
        <Year id={id} />
      </div>
      {other && (
        <MergeDialog
          keep={entity}
          drop={other}
          onClose={() => {
            setError('');
            setMerging(null);
          }}
          onMerged={(to) => {
            if (to !== id) void navigate({ to: '/finance/entidades/$id', params: { id: to }, replace: true });
          }}
          onFailed={() => setError(NOT_SAVED)}
        />
      )}
    </>
  );
}

type Change = (write: () => Promise<unknown>) => Promise<boolean>;
type FormProps = { entity: EntityDoc; canEdit: boolean; change: Change; onMerge: (id: string) => void };

function DetailsForm({ entity: { id, value }, canEdit, change, onMerge }: FormProps) {
  const { data: methods } = useLive(paymentMethods);
  const [name, setName] = useState(value.name);
  const [legalName, setLegalName] = useState(value.legalName ?? '');
  const [method, setMethod] = useState(value.defaultPaymentMethodId ?? '');
  const [notes, setNotes] = useState(value.notes ?? '');
  const [owner, setOwner] = useState<EntityRef>();
  const next = {
    name: cleanName(name),
    legalName: cleanName(legalName) || undefined,
    defaultPaymentMethodId: method || undefined,
    notes: notes.trim() || undefined,
  };
  const isChanged =
    next.name !== value.name ||
    next.legalName !== value.legalName ||
    next.defaultPaymentMethodId !== value.defaultPaymentMethodId ||
    next.notes !== value.notes;

  const save = (event: FormEvent) => {
    event.preventDefault();
    void change(async () => {
      const found = next.name === value.name ? undefined : await ownerOfName(next.name, id);
      setOwner(found);
      if (!found) await saveDetails(id, next);
    });
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <Field label="Nome">
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setOwner(undefined);
          }}
          maxLength={MAX_NAME}
          disabled={!canEdit}
          className={field}
        />
      </Field>
      {owner && (
        <Conflict text={`Já existe «${owner.name}». Fundir as duas?`} onCancel={() => setOwner(undefined)}>
          <Button size="sm" disabled={!canEdit} onClick={() => onMerge(owner.id)}>
            Fundir
          </Button>
        </Conflict>
      )}
      <Field label="Designação legal">
        <input value={legalName} onChange={(e) => setLegalName(e.target.value)} maxLength={200} disabled={!canEdit} className={field} />
      </Field>
      <Field label="Método de pagamento habitual">
        <select value={method} onChange={(e) => setMethod(e.target.value)} disabled={!canEdit} className={field}>
          <option value="">Nenhum</option>
          {methods?.list
            .filter((m) => !m.value.archived || m.id === value.defaultPaymentMethodId)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.value.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Notas">
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={MAX_NOTES}
          rows={3}
          disabled={!canEdit}
          className={`${input} py-2`}
        />
      </Field>
      <Button type="submit" disabled={!canEdit || !isChanged || next.name === ''}>
        Guardar
      </Button>
    </form>
  );
}

function Nifs({ entity: { id, value }, canEdit, change, onMerge }: FormProps) {
  const [text, setText] = useState('');
  const [isInvalid, setInvalid] = useState(false);
  const [owner, setOwner] = useState<EntityRef>();
  const nif = text.replace(/\s/g, '');
  const nifs = value.nifs ?? [];

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!isIssuerNif(nif)) {
      setInvalid(true);
      return;
    }
    void change(async () => {
      const found = await addNif(id, nif);
      setOwner(found);
      if (!found) setText('');
    });
  };

  return (
    <div className="space-y-3">
      {nifs.length > 0 && (
        <ul className="space-y-1 text-sm">
          {nifs.map((stored) => (
            <li key={stored} className="flex items-center justify-between gap-2">
              <span className="tabular-nums">{stored}</span>
              <Button
                variant="ghost"
                size="sm"
                disabled={!canEdit}
                aria-label={`Retirar o NIF ${stored}`}
                onClick={() => void change(() => removeNif(id, stored))}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setInvalid(false);
              setOwner(undefined);
            }}
            inputMode="numeric"
            aria-label="Novo NIF"
            placeholder="Novo NIF"
            aria-invalid={isInvalid}
            aria-describedby="nif-error"
            disabled={!canEdit}
            className={field}
          />
          <p id="nif-error" role="alert" className="text-destructive text-sm empty:hidden">
            {isInvalid && 'NIF inválido'}
          </p>
        </div>
        <Button type="submit" variant="outline" disabled={!canEdit || nif === ''}>
          Adicionar
        </Button>
      </form>
      {owner && (
        <Conflict text={`Pertence a «${owner.name}». Mover para esta entidade ou fundir as duas?`} onCancel={() => setOwner(undefined)}>
          <Button
            size="sm"
            disabled={!canEdit}
            onClick={() =>
              void change(() => moveNif(owner.id, id, nif)).then((isSaved) => {
                if (!isSaved) return;
                setOwner(undefined);
                setText('');
              })
            }
          >
            Mover
          </Button>
          <Button size="sm" variant="outline" disabled={!canEdit} onClick={() => onMerge(owner.id)}>
            Fundir
          </Button>
        </Conflict>
      )}
    </div>
  );
}

function MergePicker({ others, canEdit, onMerge }: { others: EntityDoc[]; canEdit: boolean; onMerge: (id: string) => void }) {
  const [id, setId] = useState('');
  if (others.length === 0) return <p className="text-muted-foreground text-sm">Não há outra entidade.</p>;
  return (
    <div className="flex gap-2">
      <select aria-label="Entidade a fundir" value={id} onChange={(e) => setId(e.target.value)} disabled={!canEdit} className={field}>
        <option value="">Escolher…</option>
        {others.map((other) => (
          <option key={other.id} value={other.id}>
            {other.value.name}
          </option>
        ))}
      </select>
      <Button variant="outline" disabled={!canEdit || !others.some((other) => other.id === id)} onClick={() => onMerge(id)}>
        Fundir…
      </Button>
    </div>
  );
}

function ruleText({ keyword, transactionType }: FinanceCategoryRule): string {
  const type = transactionType && TYPE_LABELS[transactionType];
  if (keyword === undefined) return `Sempre (${type ?? '—'})`;
  return `Com «${keyword}» na descrição${type ? ` (${type})` : ''}`;
}

function Rules({ id }: { id: string }) {
  const { data } = useLive(categoryRules);
  const names = useNames();
  const rules = data?.list.filter(({ value }) => value.entityId === id);
  if (!rules) return <p className="text-muted-foreground text-sm">A carregar…</p>;
  return (
    <div className="space-y-3 text-sm">
      {rules.length === 0 && <p className="text-muted-foreground">Sem regras.</p>}
      <ul className="space-y-2 empty:hidden">
        {rules.map(({ id: ruleId, value }) => (
          <li key={ruleId}>
            <Link to="/finance/regras/$id" params={{ id: ruleId }} className="hover:underline underline-offset-4">
              {ruleText(value)} → <strong className="font-medium">{names.category(value.categoryId)?.name ?? '—'}</strong>
            </Link>
            {!value.enabled && <span className="text-muted-foreground"> · desligada</span>}
          </li>
        ))}
      </ul>
      <Link to="/finance/regras/nova" search={{ entidade: id }} className="inline-block underline underline-offset-4">
        Nova regra
      </Link>
    </div>
  );
}

const FIRST_ROWS = 20;

/** The last 12 months, the current one included. */
function Year({ id }: { id: string }) {
  const month = addMonths(monthOf(useToday()), -11);
  const { data, failed } = useLive(entityTransactions(entityKey(id, dateIn(month, 1))));
  const names = useNames();
  const [isWhole, setWhole] = useState(false);
  const { spent, received } = spentWith(data?.list.map(({ value }) => value) ?? []);
  return (
    <Section title={`Desde ${formatMonth(month)}`} className="self-start">
      {data === undefined ? (
        <p className="text-muted-foreground text-sm">{failed ? 'Não foi possível ler os movimentos.' : 'A carregar…'}</p>
      ) : (
        <>
          <InvalidNotice count={data.invalid} />
          <dl className="flex flex-wrap gap-6">
            <Figure label="Gasto">{formatCents(spent)}</Figure>
            {received > 0 && <Figure label="Recebido">{formatCents(received)}</Figure>}
          </dl>
          {data.list.length === 0 && <p className="text-muted-foreground text-sm">Sem movimentos nos últimos 12 meses.</p>}
          <ul className="-mx-4 divide-y border-y empty:hidden">
            {data.list.slice(0, isWhole ? undefined : FIRST_ROWS).map(({ id: txId, value }) => (
              <li key={txId}>
                <p className="text-muted-foreground px-4 pt-2 text-xs">{formatDay(value.transactionDate)}</p>
                <TransactionRow id={txId} tx={value} names={names} search={{ mes: value.accountingMonth }} />
              </li>
            ))}
          </ul>
          {!isWhole && data.list.length > FIRST_ROWS && (
            <Button variant="outline" size="sm" onClick={() => setWhole(true)}>
              Mostrar todos ({data.list.length})
            </Button>
          )}
        </>
      )}
    </Section>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-xl font-semibold tracking-tight tabular-nums">{children}</dd>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

/** The name or the NIF is of another entity. */
function Conflict({ text, onCancel, children }: { text: string; onCancel: () => void; children: ReactNode }) {
  return (
    <div role="alert" className="bg-muted space-y-2 rounded-md p-3 text-sm">
      <p className="break-words">{text}</p>
      <div className="flex flex-wrap gap-2">
        {children}
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
