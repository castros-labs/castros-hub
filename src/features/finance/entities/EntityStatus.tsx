import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { entityJob, finishMerges, isMerging } from '../data/entityWrites.ts';
import { categories, categoryRules, entities, recurring } from '../data/finance.ts';

export const useEntityJob = () => useSyncExternalStore(entityJob.subscribe, entityJob.get);

/** The change that is running, and what is left of merges that stopped halfway (RF-FIN-87). */
export function EntityStatus() {
  const job = useEntityJob();
  const online = useOnline();
  const { data: all } = useLive(entities);
  const { data: rules } = useLive(categoryRules);
  const { data: templates } = useLive(recurring);
  const { data: allCategories } = useLive(categories);
  const [failed, setFailed] = useState(false);
  const checked = useRef<string>(undefined);

  // Once per visit, and again when there is something new to finish.
  useEffect(() => {
    if (!all || !rules || !templates || !allCategories || !online || job || failed) return;
    const merged = all.list.filter(({ value }) => value.mergingInto !== undefined);
    const usedBy = new Set(
      [...rules.list.map(({ value }) => value.entityId), ...templates.list.map(({ value }) => value.template.entityId)].filter(
        (id) => id !== undefined,
      ),
    );
    const key = merged.map((e) => `${e.id}:${isMerging(e)}:${e.value.nifs?.length ?? 0}:${usedBy.has(e.id)}`).join();
    if (key === checked.current) return;
    checked.current = key;
    if (merged.length === 0) return;
    finishMerges(all, usedBy, allCategories).catch(() => setFailed(true));
  }, [all, rules, templates, allCategories, online, job, failed]);

  if (job) {
    const what = job.kind === 'merge' ? `A fundir em «${job.name}»` : `A mudar o nome para «${job.name}»`;
    return (
      <div className="bg-card space-y-2 rounded-lg border p-4 text-sm">
        <p role="status">{what}…</p>
        <progress aria-label={what} value={job.done} max={Math.max(job.total, 1)} className="accent-module h-2 w-full" />
        {job.total > 0 && (
          <p className="text-muted-foreground tabular-nums">
            {job.done} de {job.total} movimentos
          </p>
        )}
      </div>
    );
  }
  const left = all?.list.some(isMerging) ?? false;
  if (!failed && !left) return null;
  const next = !online ? ' Continua quando houver ligação.' : failed ? '' : ' A continuar…';
  return (
    <div role="status" className="bg-card flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4 text-sm">
      <p>Ficou por acabar uma fusão de entidades.{next}</p>
      {online && failed && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            checked.current = undefined;
            setFailed(false);
          }}
        >
          Continuar
        </Button>
      )}
    </div>
  );
}
