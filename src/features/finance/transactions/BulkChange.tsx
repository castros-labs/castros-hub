import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { canSelect, planChange, suitsAll, type BulkChange as Wanted } from '../../../domain/finance/bulk.ts';
import { LedgerError } from '../../../domain/finance/record.ts';
import { useBatch } from '../batch.ts';
import { BatchProgress, moves, skippedText } from '../BatchProgress.tsx';
import type { Doc } from '../../../core/firebase/documents.ts';
import { changeOf, changeOne, type Written } from '../data/ledgerWrites.ts';
import { Choice, control, Field, Select } from '../../../components/fields.tsx';
import { CategorySelect } from '../fields.tsx';
import { errorText } from './ledger.ts';
import type { LedgerNames } from './names.ts';

type Selected = readonly Doc<FinanceTransaction>[];
/** The same one is used again when it did not get an answer, so nothing counts twice. */
type Step = () => Promise<Written | undefined>;

type Result = {
  isUndo: boolean;
  /** Changed, or given back. */
  count: number;
  skipped: number;
  left: readonly Step[];
  error: string;
  written: readonly Written[];
};

/** Changes the category or "Por conta de" of the chosen ones (RF-FIN-88): what it does first, then one at a time. */
export function BulkChange({
  list,
  selected,
  names,
  onSelect,
  onClear,
  onBusy,
}: {
  list: Selected;
  selected: Selected;
  names: LedgerNames;
  onSelect: (ids: Iterable<string>, isSelected: boolean) => void;
  onClear: () => void;
  /** Until the result is closed, nothing else can be chosen. */
  onBusy: (isBusy: boolean) => void;
}) {
  const online = useOnline();
  const { progress, run, stop } = useBatch();
  const [open, setOpen] = useState<'category' | 'person'>();
  const [result, setResult] = useState<Result>();
  const status = useRef<HTMLParagraphElement>(null);
  const possible = list.filter(({ value }) => canSelect(value));
  const people = names.people.filter(({ value }) => !value.archived);

  useEffect(() => {
    // The button that was pressed is not there any more.
    if (result) status.current?.focus();
  }, [result]);

  const go = async (steps: readonly Step[], before: Pick<Result, 'isUndo' | 'count' | 'skipped' | 'written'>) => {
    onBusy(true);
    setResult(undefined);
    const written = [...before.written];
    const { changed, skipped, left, failure } = await run(steps, async (step) => {
      const one = await step();
      if (one) written.push(one);
      return true;
    });
    setResult({
      isUndo: before.isUndo,
      count: before.count + changed.length,
      skipped: before.skipped + skipped,
      left,
      written,
      error: failure === undefined ? '' : failure instanceof LedgerError ? errorText(failure) : 'Parou a meio. Verifique a ligação e continue.',
    });
  };

  const change = (changes: Selected, wanted: Wanted) => {
    setOpen(undefined);
    const steps = changes.map((shown) => {
      const one = changeOf(shown);
      return () => changeOne(one, wanted);
    });
    void go(steps, { isUndo: false, count: 0, skipped: 0, written: [] });
  };

  const undo = ({ written }: Result) => {
    const steps = written.toReversed().map((one) => async () => {
      await one.undo();
      return undefined;
    });
    void go(steps, { isUndo: true, count: 0, skipped: 0, written: [] });
  };

  const close = () => {
    setResult(undefined);
    onBusy(false);
    onClear();
  };

  return (
    <section aria-label="Alterar vários" className="bg-card sticky top-16 z-30 space-y-3 rounded-lg border p-3 shadow-sm">
      {progress ? (
        <BatchProgress label="A alterar os movimentos" progress={progress} onStop={stop} />
      ) : result ? (
        <>
          <p ref={status} tabIndex={-1} role="status" className="text-sm outline-none">
            {[
              `${moves(result.count)} ${result.isUndo ? (result.count === 1 ? 'reposto' : 'repostos') : result.count === 1 ? 'alterado' : 'alterados'}.`,
              skippedText(result.skipped),
              result.left.length > 0 && `${result.left.length === 1 ? 'Falta 1' : `Faltam ${result.left.length}`}.`,
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
          {result.error && (
            <p role="alert" className="text-destructive text-sm">
              {result.error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {result.left.length > 0 && (
              <Button size="sm" disabled={!online} onClick={() => void go(result.left, result)}>
                Continuar
              </Button>
            )}
            {result.written.length > 0 && (
              <Button variant="outline" size="sm" disabled={!online} onClick={() => undo(result)}>
                Desfazer
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={close}>
              Fechar
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                disabled={possible.length === 0}
                checked={possible.length > 0 && selected.length === possible.length}
                ref={(box) => {
                  if (box) box.indeterminate = selected.length > 0 && selected.length < possible.length;
                }}
                onChange={(e) => onSelect(possible.map(({ id }) => id), e.target.checked)}
              />
              Selecionar todos ({possible.length})
            </label>
            <span role="status" className="text-muted-foreground text-sm tabular-nums">
              {selected.length === 1 ? '1 selecionado' : `${selected.length} selecionados`}
            </span>
            <span className="flex flex-wrap gap-2 sm:ml-auto">
              <Button size="sm" disabled={!online || selected.length === 0} onClick={() => setOpen('category')}>
                Mudar categoria…
              </Button>
              {(people.length > 0 || selected.some(({ value }) => value.thirdParty)) && (
                <Button size="sm" disabled={!online || selected.length === 0} onClick={() => setOpen('person')}>
                  Por conta de…
                </Button>
              )}
            </span>
          </div>
          <p className="text-muted-foreground text-xs">
            {online ? 'Só despesas e receitas confirmadas.' : 'Sem ligação. Pode exportar, mas não alterar.'}
          </p>
        </>
      )}
      {open === 'category' && <CategoryDialog selected={selected} names={names} onClose={() => setOpen(undefined)} onConfirm={change} />}
      {open === 'person' && <PersonDialog selected={selected} names={names} onClose={() => setOpen(undefined)} onConfirm={change} />}
    </section>
  );
}

type DialogProps = { selected: Selected; names: LedgerNames; onClose: () => void; onConfirm: (changes: Selected, wanted: Wanted) => void };

function CategoryDialog({ selected, names, onClose, onConfirm }: DialogProps) {
  const [categoryId, setCategoryId] = useState('');
  const types = [...new Set(selected.map(({ value }) => value.type))];
  const options = names.categories.filter(({ value }) => !value.archived && suitsAll(types, value.kind));
  return (
    <WantedDialog
      title="Mudar a categoria"
      selected={selected}
      names={names}
      wanted={categoryId ? { categoryId } : undefined}
      onClose={onClose}
      onConfirm={onConfirm}
    >
      <Field label="Categoria" hint={types.length > 1 ? 'Há despesas e receitas: só servem as categorias de atividades.' : undefined}>
        {(aria) => <CategorySelect {...aria} value={categoryId} types={types} categories={options} empty="Escolher…" onChange={setCategoryId} />}
      </Field>
    </WantedDialog>
  );
}

const NOBODY = '-';

function PersonDialog({ selected, names, onClose, onConfirm }: DialogProps) {
  const [personId, setPersonId] = useState('');
  const [mode, setMode] = useState<'all' | 'half' | 'percent'>('all');
  const [typed, setTyped] = useState('');
  const other = /^\d{1,3}$/.test(typed) ? Number(typed) : 0;
  const percent = mode === 'all' ? 100 : mode === 'half' ? 50 : other;
  const isPossible = percent >= 1 && percent <= 100;
  const isSomeone = personId !== '' && personId !== NOBODY;
  const wanted = personId === NOBODY ? { part: undefined } : isSomeone && isPossible ? { part: { thirdPartyId: personId, percent } } : undefined;
  const options = [
    { id: NOBODY, value: { name: 'Ninguém' } },
    ...names.people.filter(({ value }) => !value.archived),
  ];
  return (
    <WantedDialog title="Mudar «Por conta de»" selected={selected} names={names} wanted={wanted} onClose={onClose} onConfirm={onConfirm}>
      <Field label="Por conta de">{(aria) => <Select {...aria} value={personId} options={options} onChange={setPersonId} />}</Field>
      {isSomeone && (
        <Choice
          label="Parte da pessoa"
          options={[
            ['all', '100%'],
            ['half', '50/50'],
            ['percent', 'Outra %'],
          ]}
          value={mode}
          onChange={setMode}
        />
      )}
      {isSomeone && mode === 'percent' && (
        <Field label="Parte da pessoa (%)" error={typed !== '' && !isPossible ? 'Um número inteiro de 1 a 100.' : undefined}>
          {(aria) => (
            <input {...aria} value={typed} onChange={(e) => setTyped(e.target.value.trim())} inputMode="numeric" autoComplete="off" maxLength={3} className={control} />
          )}
        </Field>
      )}
    </WantedDialog>
  );
}

/** What was chosen, and what it does before it is done. */
function WantedDialog({
  title,
  selected,
  names,
  wanted,
  onClose,
  onConfirm,
  children,
}: DialogProps & { title: string; wanted: Wanted | undefined; children: ReactNode }) {
  const plan = wanted && planChange(selected, wanted, names.category);
  const count = plan?.changes.length ?? 0;
  return (
    <ConfirmDialog
      open
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title={title}
      description={selected.length === 1 ? '1 movimento selecionado.' : `${selected.length} movimentos selecionados.`}
      confirmLabel={count > 0 ? `Alterar ${moves(count)}` : 'Alterar'}
      confirmDisabled={count === 0}
      onConfirm={() => plan && onConfirm(plan.changes, wanted)}
    >
      {children}
      <div role="status" className="space-y-1 text-sm">
        {plan && (
          <>
            <p>
              {count === 0 ? 'Já estão todos assim.' : `${count === 1 ? 'Muda 1' : `Mudam ${count}`}.`}
              {count > 0 && plan.same > 0 && ` ${plan.same === 1 ? '1 já está assim' : `${plan.same} já estão assim`}.`}
            </p>
            {[...plan.balances].map(([id, cents]) => (
              <p key={id}>
                Saldo de {names.thirdParty(id)?.name ?? '—'}: {cents > 0 ? '+' : ''}
                {formatCents(cents)}
              </p>
            ))}
          </>
        )}
      </div>
    </ConfirmDialog>
  );
}
