import { ArrowUpDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { useLive } from '../../../core/live.ts';
import { MAX_NOTES, mergeDetails } from '../../../domain/finance/entities.ts';
import { countTransactions, mergeEntities } from '../data/entityWrites.ts';
import { categories, categoryRules, recurring } from '../data/finance.ts';
import { counted } from '../texts.tsx';
import type { EntityDoc } from './entities.ts';

/** What a merge does, before it is done: there is no way back (RF-FIN-87). */
export function MergeDialog({
  keep,
  drop,
  onClose,
  onMerged,
  onFailed,
}: {
  keep: EntityDoc;
  drop: EntityDoc;
  onClose: () => void;
  onMerged?: (id: string) => void;
  onFailed: () => void;
}) {
  const [isSwapped, setSwapped] = useState(false);
  const [to, from] = isSwapped ? [drop, keep] : [keep, drop];
  const { data: allCategories } = useLive(categories);
  const { data: rules } = useLive(categoryRules);
  const { data: templates } = useLive(recurring);
  // By entity: undefined while the server answers, null when it did not.
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const total = counts[from.id];

  useEffect(() => {
    let isCurrent = true;
    const set = (count: number | null) => isCurrent && setCounts((before) => ({ ...before, [from.id]: count }));
    countTransactions(from.id, from.value.name).then(
      ({ transactions }) => set(transactions),
      () => set(null),
    );
    return () => {
      isCurrent = false;
    };
  }, [from.id, from.value.name]);

  const nifs = from.value.nifs?.length ?? 0;
  const ruleCount = rules?.list.filter(({ value }) => value.entityId === from.id).length ?? 0;
  const templateCount = templates?.list.filter(({ value }) => value.template.entityId === from.id).length ?? 0;
  const parts = [
    typeof total === 'number' && counted(total, 'movimento', 'movimentos'),
    nifs > 0 && `${nifs} NIF`,
    ruleCount > 0 && counted(ruleCount, 'regra', 'regras'),
    templateCount > 0 && counted(templateCount, 'recorrente', 'recorrentes'),
  ].filter((part) => part !== false);
  const { notes, legalName } = from.value;
  const details = mergeDetails(from.value, to.value);
  const losesNotes = Boolean(notes) && notes !== to.value.notes && details.notes === undefined;
  const losesLegalName = Boolean(legalName) && legalName !== to.value.legalName && details.legalName === undefined;

  const merge = () => {
    if (!allCategories) return;
    onClose();
    mergeEntities(from.id, { id: to.id, name: to.value.name }, allCategories).then(() => onMerged?.(to.id), onFailed);
  };

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Fundir as duas entidades?"
      description="Tudo passa para a que fica. Não é possível desfazer."
      confirmLabel="Fundir"
      destructive
      confirmDisabled={!allCategories || !rules || !templates || typeof total !== 'number'}
      onConfirm={merge}
    >
      <dl className="space-y-3 rounded-lg border p-4 text-sm">
        <div>
          <dt className="text-muted-foreground text-xs">Fica</dt>
          <dd className="font-medium break-words">{to.value.name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Desaparece</dt>
          <dd className="font-medium break-words">{from.value.name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-xs">Passa para a que fica</dt>
          <dd role="status">
            {total === undefined ? 'A contar…' : total === null ? 'Não foi possível contar os movimentos. Verifique a ligação.' : parts.join(' · ')}
          </dd>
        </div>
      </dl>
      {losesLegalName && (
        <p className="text-sm">A designação legal «{legalName}» perde-se, porque a que fica já tem outra.</p>
      )}
      {losesNotes && (
        <p className="text-sm">As notas da que desaparece perdem-se: juntas passam dos {MAX_NOTES} caracteres.</p>
      )}
      <Button variant="outline" size="sm" onClick={() => setSwapped(!isSwapped)}>
        <ArrowUpDown aria-hidden />
        Trocar a que fica
      </Button>
    </ConfirmDialog>
  );
}
