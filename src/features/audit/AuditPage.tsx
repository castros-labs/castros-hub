import { createLazyRoute, Link } from '@tanstack/react-router';
import type { QueryDocumentSnapshot } from 'firebase/firestore/lite';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../../components/ui/button.tsx';
import { formatInstant } from '../../core/i18n/format.ts';
import { readAudit, type AuditEntry, type AuditPage as Page } from './entries.ts';
import { AUDIT_ACTIONS, AUDIT_APPS, auditSearch, type AuditSearch } from './search.ts';

export const Route = createLazyRoute('/definicoes/registo')({ component: AuditPage });

const field =
  'border-input bg-background focus-visible:ring-ring/50 h-10 w-full rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px]';

/** What was deleted, merged or restored, and when (RF-HUB-39). */
function AuditPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const change = (part: AuditSearch) => void navigate({ search: (before) => ({ ...before, ...part }), replace: true });
  const hasFilter = Object.values(search).some((value) => value !== undefined);
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
      <Link to="/definicoes" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
        <ArrowLeft aria-hidden className="size-4" />
        Definições
      </Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Registo de alterações</h1>
        <p className="text-muted-foreground text-sm">Eliminações, fusões, reposições e segurança. Nada aqui se pode mudar ou apagar.</p>
      </header>
      <div role="search" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Labelled label="App">
          <select className={field} value={search.app ?? ''} onChange={({ target }) => change({ app: auditSearch({ app: target.value }).app })}>
            <Options labels={AUDIT_APPS} />
          </select>
        </Labelled>
        <Labelled label="Ação">
          <select className={field} value={search.acao ?? ''} onChange={({ target }) => change({ acao: auditSearch({ acao: target.value }).acao })}>
            <Options labels={AUDIT_ACTIONS} />
          </select>
        </Labelled>
        <Labelled label="De">
          <input type="date" className={field} value={search.de ?? ''} max={search.ate} onChange={({ target }) => change({ de: target.value || undefined })} />
        </Labelled>
        <Labelled label="Até">
          <input type="date" className={field} value={search.ate ?? ''} min={search.de} onChange={({ target }) => change({ ate: target.value || undefined })} />
        </Labelled>
      </div>
      {/* Other filters start again from the first page. */}
      <Entries key={JSON.stringify(search)} search={search} hasFilter={hasFilter} />
    </div>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="space-y-1 text-sm">
      <span className="text-muted-foreground block">{label}</span>
      {children}
    </label>
  );
}

function Options({ labels }: { labels: Record<string, string> }) {
  return (
    <>
      <option value="">Todas</option>
      {Object.entries(labels).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </>
  );
}

function Entries({ search, hasFilter }: { search: AuditSearch; hasFilter: boolean }) {
  /** Where each page after the first one starts. */
  const [starts, setStarts] = useState<QueryDocumentSnapshot[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{ page: Page | null; of: unknown }>();
  const request = `${starts.length}-${attempt}`;

  useEffect(() => {
    let isCurrent = true;
    const show = (page: Page | null) => {
      if (isCurrent) setAnswer({ page, of: request });
    };
    readAudit(search, starts.at(-1)).then(show, () => show(null));
    return () => {
      isCurrent = false;
    };
  }, [search, starts, request]);

  if (answer?.of !== request) return <p className="text-muted-foreground text-sm">A carregar…</p>;
  const { page } = answer;
  if (!page) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-destructive">Não foi possível ler o registo. Verifique a ligação.</p>
        <Button variant="outline" onClick={() => setAttempt(attempt + 1)}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  const { next } = page;
  return (
    <>
      {page.entries.length === 0 ? (
        <p role="status" className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
          {hasFilter ? 'Nada com estes critérios.' : 'Ainda não há nada no registo.'}
        </p>
      ) : (
        <ul className="bg-card divide-y rounded-lg border">
          {page.entries.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ul>
      )}
      {(starts.length > 0 || next) && (
        <nav aria-label="Páginas do registo" className="flex items-center justify-between gap-2">
          <Button variant="outline" disabled={starts.length === 0} onClick={() => setStarts(starts.slice(0, -1))}>
            Mais recentes
          </Button>
          <span role="status" className="text-muted-foreground text-sm">
            Página {starts.length + 1}
          </span>
          <Button variant="outline" disabled={!next} onClick={() => next && setStarts([...starts, next])}>
            Mais antigas
          </Button>
        </nav>
      )}
    </>
  );
}

function Entry({ entry: { at, app, action, summary, targetPath } }: { entry: AuditEntry }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-2.5">
      <div className="min-w-0 flex-1 basis-60">
        <p className="text-sm font-medium break-words">{summary}</p>
        <p className="text-muted-foreground text-xs break-all">
          {app} · {action} · {targetPath}
        </p>
      </div>
      {at && <time className="text-muted-foreground text-xs whitespace-nowrap tabular-nums" dateTime={at.toISOString()}>{formatInstant(at)}</time>}
    </li>
  );
}
