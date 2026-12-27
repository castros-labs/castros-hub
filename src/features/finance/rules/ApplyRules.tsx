import { useEffect, useRef, useState } from 'react';
import { Section } from '../../../components/Section.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { applyRules, type Applied } from '../../../domain/finance/rules.ts';
import { useBatch, type Batch } from '../batch.ts';
import { BatchProgress, moves, skippedText } from '../BatchProgress.tsx';
import type { Doc } from '../../../core/firebase/documents.ts';
import { categories, categoryRules, entities, uncategorizedTransactions } from '../data/finance.ts';
import { categorize, changeOf } from '../data/ledgerWrites.ts';
import { auditApply } from '../data/ruleWrites.ts';
import { InvalidNotice } from '../texts.tsx';
import { signedAmount } from '../transactions/amount.ts';
import { kindOf, ruleTitle } from './rules.ts';

/** "Aplicar aos por categorizar" (RF-FIN-26): shows what changes, and only then changes it. Reads nothing until it is opened. */
export function ApplyRules() {
  const [isOpen, setOpen] = useState<boolean>();
  const online = useOnline();
  if (!isOpen) {
    return (
      <Button variant="outline" disabled={!online} autoFocus={isOpen === false} onClick={() => setOpen(true)}>
        Aplicar aos por categorizar…
      </Button>
    );
  }
  return <Preview onClose={() => setOpen(false)} />;
}

function Preview({ onClose }: { onClose: () => void }) {
  const online = useOnline();
  const { data: waiting, failed } = useLive(uncategorizedTransactions);
  const { data: rules } = useLive(categoryRules);
  const { data: allCategories } = useLive(categories);
  const { data: merchants } = useLive(entities);
  const { progress, run, stop } = useBatch();
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  // Changed here already: the list takes a moment to hear about it.
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
  const title = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    title.current?.focus();
  }, []);

  const plan =
    waiting && rules && allCategories && applyRules(rules.list, waiting.list.filter(({ id }) => !settled.has(id)), kindOf(allCategories));

  const apply = async (changes: readonly Applied[]) => {
    setError('');
    setResult('');
    let batch: Batch<Applied>;
    try {
      batch = await run(
        changes,
        ({ id, value, result: given }) => categorize(changeOf({ id, value }), given),
        () => auditApply(changes.length),
      );
    } catch (failure) {
      const isRefused = failure instanceof Error && 'code' in failure && failure.code === 'permission-denied';
      setError(
        isRefused
          ? 'O servidor recusou e nada mudou. Falta publicar as regras novas do Firestore.'
          : 'Nada mudou. Verifique a ligação e tente de novo.',
      );
      return;
    }
    const { changed, skipped, left, failure } = batch;
    setSettled((before) => new Set([...before, ...changed.map(({ id }) => id)]));
    setResult(
      [
        `${moves(changed.length)} com categoria.`,
        skippedText(skipped),
        left.length > 0 && 'Os restantes ficaram por categorizar: pode aplicar outra vez.',
      ]
        .filter(Boolean)
        .join(' '),
    );
    if (failure !== undefined) setError('Parou a meio. Verifique a ligação e aplique outra vez.');
    title.current?.focus();
  };

  return (
    <Section
      title={
        <span ref={title} tabIndex={-1} className="outline-none">
          Aplicar aos por categorizar
        </span>
      }
    >
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {failed ? 'Não foi possível ler os movimentos. Verifique a ligação.' : error}
      </p>
      <p role="status" className="text-sm empty:hidden">
        {result}
      </p>
      {progress ? (
        <BatchProgress label="A aplicar as regras" progress={progress} onStop={stop} />
      ) : !plan ? (
        !failed && <p className="text-muted-foreground text-sm">A carregar…</p>
      ) : (
        <>
          <InvalidNotice count={waiting.invalid} />
          <p className="text-sm">
            {plan.changes.length === 0
              ? plan.left === 0
                ? 'Não há movimentos por categorizar.'
                : `Nenhuma regra serve para ${plan.left === 1 ? 'o movimento' : `os ${plan.left} movimentos`} por categorizar.`
              : `${moves(plan.changes.length)} ${plan.changes.length === 1 ? 'passa' : 'passam'} a ter categoria. ${
                  plan.left === 0 ? 'Não fica nenhum por categorizar.' : `${plan.left === 1 ? 'Fica 1' : `Ficam ${plan.left}`} por categorizar.`
                }`}
          </p>
          {plan.changes.length > 0 && (
            <ul className="max-h-80 divide-y overflow-y-auto rounded-md border" tabIndex={0} aria-label="Movimentos que mudam">
              {plan.changes.map(({ id, value, result: { categoryId, ruleId } }) => {
                const rule = rules?.find(ruleId);
                return (
                  <ChangeRow
                    key={id}
                    transaction={{ id, value }}
                    text={`→ ${allCategories?.find(categoryId)?.name ?? '—'}`}
                    note={rule && `Regra: ${ruleTitle(rule, merchants)}`}
                  />
                );
              })}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {plan.changes.length > 0 && (
              <Button disabled={!online} onClick={() => void apply(plan.changes)}>
                Aplicar a {moves(plan.changes.length)}
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Fechar
            </Button>
          </div>
          {plan.changes.length > 0 && (
            <p className="text-muted-foreground text-xs">Não há «Desfazer» para todos: depois, muda-se a categoria um a um.</p>
          )}
        </>
      )}
    </Section>
  );
}

/** A transaction and what a rule does to it. */
export function ChangeRow({ transaction: { value: tx }, text, note }: { transaction: Doc<FinanceTransaction>; text: string; note?: string | undefined }) {
  const title = tx.entityName ?? tx.description;
  return (
    <li className="flex items-start gap-4 px-3 py-2 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block break-words">
          <span className="font-medium">{title}</span> {text}
        </span>
        <span className="text-muted-foreground block text-xs break-words">
          {[formatDate(tx.transactionDate), tx.description !== title && tx.description, note].filter(Boolean).join(' · ')}
        </span>
      </span>
      <span className="whitespace-nowrap tabular-nums">{signedAmount(tx)}</span>
    </li>
  );
}
