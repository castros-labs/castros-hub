import { useEffect, useRef, useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { useOnline } from '../../../core/online.ts';
import { suggestKeyword } from '../../../domain/finance/categorize.ts';
import { MAX_KEYWORD, SHORT_KEYWORD } from '../../../domain/finance/rules.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import { learnRule, type RuleDraft } from '../data/ruleWrites.ts';
import { control, Field } from '../../../components/fields.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { SHORT_HINT } from './rules.ts';

/** A transaction that was just stored, of a merchant, with a category chosen by hand. */
export type Learnable = FinanceTransaction & { entityId: string; categoryId: string };

/** "Guardar como regra?" (RF-FIN-24). The transaction is stored already, so leaving is "Só desta vez". */
export function SaveRule({ tx, categoryName, onLeave }: { tx: Learnable; categoryName: string; onLeave: () => void }) {
  const online = useOnline();
  const title = useRef<HTMLHeadingElement>(null);
  const [text, setText] = useState(() => suggestKeyword(tx.description, tx.entityName ?? ''));
  const { attempt, isBusy, error } = useAttempt(onLeave);
  const keyword = normalizeText(text);
  const merchant = tx.entityName ?? 'este comerciante';
  useEffect(() => title.current?.focus(), []);

  const learn = (draft: RuleDraft) =>
    attempt(async () => {
      await learnRule(draft, tx.type);
      showNotice('Regra guardada.');
    });
  const { entityId, categoryId, type } = tx;
  const off = !online || isBusy;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="space-y-1">
        <h1 ref={title} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          Guardar como regra?
        </h1>
        <p className="text-sm">O movimento já está guardado. Usar «{categoryName}» nos próximos?</p>
      </div>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <Button
        variant="outline"
        disabled={off}
        onClick={() => void learn({ kind: 'entityType', entityId, transactionType: type, categoryId })}
        className="h-auto min-h-10 max-w-full whitespace-normal"
      >
        Sempre para {merchant}
      </Button>
      <form
        noValidate
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (keyword && !off) void learn({ kind: 'entityKeyword', entityId, keyword, categoryId });
        }}
      >
        <Field
          label="Quando a descrição tiver…"
          hint={keyword && keyword.length < SHORT_KEYWORD ? SHORT_HINT : `Palavra, ou o início dela. Só em ${merchant}.`}
        >
          {(aria) => <input {...aria} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" maxLength={MAX_KEYWORD} className={control} />}
        </Field>
        <Button type="submit" variant="outline" disabled={off || !keyword}>
          Usar esta palavra
        </Button>
      </form>
      <Button variant="ghost" onClick={onLeave} className="-ml-4">
        Só desta vez
      </Button>
    </div>
  );
}
