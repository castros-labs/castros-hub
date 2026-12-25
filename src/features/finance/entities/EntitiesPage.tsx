import { createLazyRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceEntity } from '../../../contracts/index.ts';
import { formatInstantDate } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { matchesEntity, similarGroups, usesOf } from '../../../domain/finance/entities.ts';
import { counted, InvalidNotice } from '../texts.tsx';
import { NOT_SAVED, useEntities, type EntityDoc } from './entities.ts';
import { EntityStatus, useEntityJob } from './EntityStatus.tsx';
import { MergeDialog } from './MergeDialog.tsx';

export const Route = createLazyRoute('/finance/entidades')({ component: EntitiesPage });

const FILTERS = [
  [undefined, 'Todas'],
  ['sem-nif', 'Sem NIF'],
  ['parecidos', 'Nome parecido'],
] as const;

/** The latest used first; the ones never used, last. */
const latestFirst = (a: EntityDoc, b: EntityDoc) =>
  Date.parse(b.value.lastUsedAt ?? '1970-01-01') - Date.parse(a.value.lastUsedAt ?? '1970-01-01') ||
  a.value.name.localeCompare(b.value.name, 'pt');

/** With a NIF, and then the most used: the one that most likely stays. */
const strongestFirst = (a: EntityDoc, b: EntityDoc) =>
  Number(Boolean(b.value.nifs?.length)) - Number(Boolean(a.value.nifs?.length)) || usesOf(b.value) - usesOf(a.value);

/** Merchants (RF-FIN-84). The text of the search is not in the address: it can be a NIF. */
function EntitiesPage() {
  const { ver } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { all, active, failed } = useEntities();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const shown = active?.filter(({ value }) => (ver !== 'sem-nif' || !value.nifs?.length) && matchesEntity(value, text)).sort(latestFirst);
  // A group shows whole when one of its names is found.
  const groups =
    ver === 'parecidos' && active
      ? similarGroups(active).filter((group) => group.some(({ value }) => matchesEntity(value, text)))
      : undefined;
  const count = groups ? groups.length : shown?.length;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Entidades</h1>
      <EntityStatus />
      <div role="search" className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Pesquisar por nome ou NIF"
          placeholder="Nome ou NIF"
          className="border-input bg-background focus-visible:ring-ring/50 h-10 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] sm:w-64"
        />
        <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-1">
          {FILTERS.map(([value, label]) => (
            <Button
              key={label}
              variant={ver === value ? 'default' : 'outline'}
              aria-pressed={ver === value}
              onClick={() => void navigate({ search: { ver: value }, replace: true })}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {failed ? 'Não foi possível ler as entidades. Verifique a ligação e volte a abrir a página.' : error}
      </p>
      {all && <InvalidNotice count={all.invalid} />}
      {shown === undefined || count === undefined ? (
        !failed && <p className="text-muted-foreground text-sm">A carregar…</p>
      ) : (
        <>
          <p role="status" className="text-muted-foreground text-sm">
            {groups ? counted(count, 'grupo de nomes parecidos', 'grupos de nomes parecidos') : counted(count, 'entidade', 'entidades')}
          </p>
          {count === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
              {active?.length === 0
                ? 'Ainda não há entidades. São criadas na app, ao registar um movimento com um nome novo.'
                : 'Nenhuma entidade com estes critérios.'}
            </p>
          ) : groups ? (
            <ul className="space-y-3">
              {groups.map((group) => (
                <li key={group.map(({ id }) => id).join()}>
                  <SimilarGroup group={group} onError={setError} />
                </li>
              ))}
            </ul>
          ) : (
            <EntityList entities={shown} />
          )}
        </>
      )}
    </div>
  );
}

function EntityList({ entities }: { entities: readonly EntityDoc[] }) {
  return (
    <ul className="bg-card divide-y rounded-lg border">
      {entities.map(({ id, value }) => (
        <li key={id}>
          <EntityRow id={id} entity={value} />
        </li>
      ))}
    </ul>
  );
}

function EntityRow({ id, entity }: { id: string; entity: FinanceEntity }) {
  const nifs = entity.nifs ?? [];
  return (
    <Link
      to="/finance/entidades/$id"
      params={{ id }}
      className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-4 px-4 py-2.5 outline-none focus-visible:ring-[3px]"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{entity.name}</span>
        <span className="text-muted-foreground block text-xs break-words">
          {nifs.length > 0 ? `NIF ${nifs.join(', ')}` : 'Sem NIF'} · {counted(usesOf(entity), 'uso', 'usos')}
        </span>
      </span>
      {entity.lastUsedAt && (
        <span className="text-muted-foreground text-right text-xs whitespace-nowrap tabular-nums">
          <span className="sr-only">Último uso: </span>
          {formatInstantDate(new Date(entity.lastUsedAt))}
        </span>
      )}
    </Link>
  );
}

function SimilarGroup({ group, onError }: { group: readonly EntityDoc[]; onError: (text: string) => void }) {
  const [isOpen, setOpen] = useState(false);
  const online = useOnline();
  const job = useEntityJob();
  const [keep, drop, ...others] = [...group].sort(strongestFirst);
  if (!keep || !drop) return null;
  return (
    <div className="space-y-2">
      <EntityList entities={[keep, drop, ...others]} />
      {others.length === 0 ? (
        <Button variant="outline" size="sm" disabled={!online || job !== null} onClick={() => setOpen(true)}>
          Fundir as duas
        </Button>
      ) : (
        <p className="text-muted-foreground text-xs">Para fundir, abra a que fica.</p>
      )}
      {isOpen && (
        <MergeDialog
          keep={keep}
          drop={drop}
          onClose={() => {
            onError('');
            setOpen(false);
          }}
          onFailed={() => onError(NOT_SAVED)}
        />
      )}
    </div>
  );
}
