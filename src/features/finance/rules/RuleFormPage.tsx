import { createLazyRoute, useRouter } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceCategory, FinanceCategoryRule, FinanceEntity, FinanceRuleKind, FinanceTransaction } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { LEVELS, suggestKeyword, type Rule } from '../../../domain/finance/categorize.ts';
import { MAX_KEYWORD, SHORT_KEYWORD, tryRule } from '../../../domain/finance/rules.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import type { Docs } from '../data/documents.ts';
import { categories, categoryRules, LATEST, latestTransactions, oneTransaction } from '../data/finance.ts';
import { deleteRule, newRuleId, ruleFrom, saveRule, type RuleDraft } from '../data/ruleWrites.ts';
import { useEntities, type EntityDoc } from '../entities/entities.ts';
import { CategorySelect, Choice, control, Field } from '../fields.tsx';
import { counted, UNCATEGORIZED_LABEL } from '../texts.tsx';
import { useAttempt } from '../transactions/ledger.ts';
import { ChangeRow } from './ApplyRules.tsx';
import { KIND_LABELS, kindOf, ruleTitle, SHORT_HINT } from './rules.ts';

export const NewRoute = createLazyRoute('/finance/regras/nova')({ component: NewRulePage });
export const EditRoute = createLazyRoute('/finance/regras/$id')({ component: EditRulePage });

const TYPES = ['expense', 'income'] as const;
type RuleType = (typeof TYPES)[number];
const isRuleType = (type: string | undefined): type is RuleType => TYPES.some((value) => value === type);

type Fields = {
  kind: FinanceRuleKind;
  entity: string;
  keyword: string;
  /** Empty: both. */
  type: RuleType | '';
  categoryId: string;
};

const EMPTY: Fields = { kind: 'globalKeyword', entity: '', keyword: '', type: '', categoryId: '' };

/** "Criar regra", from a transaction: the same as the question after recording it. */
function fromTransaction(tx: FinanceTransaction, entity: FinanceEntity | undefined): Fields {
  return {
    kind: entity ? 'entityType' : 'globalKeyword',
    entity: entity?.name ?? '',
    keyword: suggestKeyword(tx.description, tx.entityName ?? ''),
    type: isRuleType(tx.type) ? tx.type : '',
    categoryId: tx.categoryId ?? '',
  };
}

function useLeave(): () => void {
  const router = useRouter();
  return () => {
    if (router.history.canGoBack()) router.history.back();
    else void router.navigate({ to: '/finance/regras', replace: true });
  };
}

type Data = { categories: Docs<FinanceCategory>; rules: Docs<FinanceCategoryRule>; all: Docs<FinanceEntity>; active: EntityDoc[] };

function useData(): { data: Data | undefined; failed: boolean } {
  const { data: allCategories, failed: noCategories } = useLive(categories);
  const { data: rules, failed: noRules } = useLive(categoryRules);
  const { all, active, failed } = useEntities();
  return {
    data: allCategories && rules && all && active && { categories: allCategories, rules, all, active },
    failed: noCategories || noRules || failed,
  };
}

function NewRulePage() {
  const { mov, entidade } = NewRoute.useSearch();
  return mov === undefined ? <New entityId={entidade} /> : <FromTransaction id={mov} />;
}

function New({ entityId }: { entityId: string | undefined }) {
  const { data, failed } = useData();
  const [id] = useState(newRuleId);
  if (!data) return <Page title="Nova regra">{<Waiting failed={failed} />}</Page>;
  const entity = data.active.find((item) => item.id === entityId)?.value;
  return (
    <Page title="Nova regra">
      <RuleForm id={id} data={data} start={entity ? { ...EMPTY, kind: 'entityType', entity: entity.name, type: 'expense' } : EMPTY} />
    </Page>
  );
}

function FromTransaction({ id: transactionId }: { id: string }) {
  const { data, failed } = useData();
  const { data: tx, failed: noTransaction } = useLive(oneTransaction(transactionId));
  const [id] = useState(newRuleId);
  if (!data || (tx === undefined && !noTransaction)) return <Page title="Nova regra">{<Waiting failed={failed} />}</Page>;
  const entity = data.active.find((item) => item.id === tx?.entityId)?.value;
  return (
    <Page title="Nova regra">
      <RuleForm id={id} data={data} start={tx ? fromTransaction(tx, entity) : EMPTY} />
    </Page>
  );
}

function EditRulePage() {
  const { id } = EditRoute.useParams();
  return <Edit key={id} id={id} />;
}

function Edit({ id }: { id: string }) {
  const { data, failed } = useData();
  if (!data) return <Page title="Regra">{<Waiting failed={failed} />}</Page>;
  const rule = data.rules.find(id);
  if (!rule) {
    return (
      <Page title="Regra">
        <p className="text-sm">Esta regra já não existe.</p>
      </Page>
    );
  }
  const { kind, entityId, keyword = '', transactionType, categoryId } = rule;
  const start: Fields = {
    kind,
    entity: data.all.find(entityId)?.name ?? '',
    keyword,
    type: isRuleType(transactionType) ? transactionType : '',
    categoryId,
  };
  return (
    <Page title="Regra">
      {!rule.enabled && <p className="bg-muted rounded-md p-3 text-sm">Está desligada: só conta depois de a ligar na lista.</p>}
      <RuleForm id={id} data={data} start={start} rule={rule} />
    </Page>
  );
}

type Errors = Partial<Record<'entity' | 'keyword' | 'type' | 'category', string>>;

function RuleForm({ id, data, start, rule }: { id: string; data: Data; start: Fields; rule?: FinanceCategoryRule }) {
  const router = useRouter();
  const leave = useLeave();
  const online = useOnline();
  const form = useRef<HTMLFormElement>(null);
  const kindName = useId();
  const namesId = useId();
  // As it was when the page opened: another device may change it meanwhile.
  const [fields, setFields] = useState(start);
  const [attempts, setAttempts] = useState(0);
  const [tried, setTried] = useState<Rule>();
  // Another rule that is for the same thing: the owner sees it instead.
  const same = useRef<string>(undefined);
  const { attempt, isBusy, error } = useAttempt(() => {
    if (same.current === undefined) leave();
    else void router.navigate({ to: '/finance/regras/$id', params: { id: same.current }, replace: true });
  });
  const [asksDelete, setAsksDelete] = useState(false);
  const set = (next: Partial<Fields>) => {
    setFields((now) => ({ ...now, ...next }));
    setTried(undefined);
  };

  const { kind, type, categoryId } = fields;
  const hasEntity = kind !== 'globalKeyword';
  const hasKeyword = kind !== 'entityType';
  const keyword = normalizeText(fields.keyword);
  // The one it had, even if it was merged into another since.
  const entityId =
    rule?.entityId !== undefined && fields.entity === start.entity
      ? rule.entityId
      : data.active.find(({ value }) => value.normalizedName === normalizeText(fields.entity))?.id;
  const kindOfCategory = data.categories.find(categoryId)?.kind;

  const errors: Errors = {};
  if (hasEntity && entityId === undefined) errors.entity = fields.entity.trim() ? 'Escolha um comerciante da lista.' : 'Escolha o comerciante.';
  if (hasKeyword && !keyword) errors.keyword = 'Escreva a palavra.';
  if (!hasKeyword && !type) errors.type = 'Escolha despesas ou receitas.';
  if (!categoryId) errors.category = 'Escolha a categoria.';
  else if (type && (kindOfCategory === 'income' || kindOfCategory === 'expense') && kindOfCategory !== type) {
    errors.category = 'Esta categoria não serve para este tipo de movimento.';
  }
  const isWrong = Object.keys(errors).length > 0;
  const shown: Errors = attempts > 0 ? errors : {};

  useEffect(() => {
    if (attempts > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);

  const draft: RuleDraft = {
    kind,
    categoryId,
    ...(hasEntity && entityId !== undefined && { entityId }),
    ...(hasKeyword && { keyword }),
    ...(type && { transactionType: type }),
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAttempts((count) => count + 1);
    if (isWrong || !online) return;
    void attempt(async () => {
      same.current = await saveRule(id, draft, rule === undefined);
      showNotice(same.current === undefined ? 'Regra guardada.' : 'Já havia uma regra para o mesmo: é esta. Nada foi guardado.');
    });
  };

  const test = () => {
    setAttempts((count) => count + 1);
    if (isWrong) return;
    const next = ruleFrom(draft, 'manual');
    // In the same level it keeps its place.
    setTried({ id, value: rule?.kind === kind ? { ...next, priority: rule.priority } : next });
  };

  const usable = data.categories.list.filter((category) => !category.value.archived || category.id === start.categoryId);
  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-4">
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode testar, mas não guardar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Quando usar</legend>
        {LEVELS.map((value) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input type="radio" name={kindName} checked={kind === value} onChange={() => set({ kind: value })} className="size-4" />
            {KIND_LABELS[value]}
          </label>
        ))}
      </fieldset>
      {hasEntity && (
        <Field label="Comerciante" error={shown.entity}>
          {(aria) => (
            <>
              <input
                {...aria}
                list={namesId}
                value={fields.entity}
                onChange={(e) => set({ entity: e.target.value })}
                autoComplete="off"
                maxLength={120}
                className={control}
              />
              <datalist id={namesId}>
                {data.active.map((item) => (
                  <option key={item.id} value={item.value.name} />
                ))}
              </datalist>
            </>
          )}
        </Field>
      )}
      {hasKeyword && (
        <Field
          label="Palavra na descrição"
          error={shown.keyword}
          hint={keyword && keyword.length < SHORT_KEYWORD ? SHORT_HINT : 'Palavra, ou o início dela. Sem distinguir maiúsculas nem acentos.'}
        >
          {(aria) => (
            <input
              {...aria}
              value={fields.keyword}
              onChange={(e) => set({ keyword: e.target.value })}
              autoComplete="off"
              maxLength={MAX_KEYWORD}
              className={control}
            />
          )}
        </Field>
      )}
      <div className="space-y-1">
        <Choice
          label="Movimentos"
          options={[...(hasKeyword ? ([['', 'Todos']] as const) : []), ['expense', 'Despesas'], ['income', 'Receitas']]}
          value={type}
          onChange={(next) => set({ type: next })}
        />
        {shown.type && (
          <p role="alert" className="text-destructive text-sm">
            {shown.type}
          </p>
        )}
      </div>
      <Field label="Categoria" error={shown.category}>
        {(aria) => (
          <CategorySelect
            {...aria}
            value={categoryId}
            types={type ? [type] : TYPES}
            categories={usable}
            empty="Escolher…"
            onChange={(next) => set({ categoryId: next })}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!online || isBusy}>
          {isBusy ? 'A guardar…' : 'Guardar'}
        </Button>
        <Button variant="outline" onClick={test}>
          Testar
        </Button>
        <Button variant="ghost" onClick={leave}>
          Cancelar
        </Button>
        {rule && (
          <Button variant="ghost" disabled={!online || isBusy} onClick={() => setAsksDelete(true)} className="text-destructive sm:ml-auto">
            Eliminar regra
          </Button>
        )}
      </div>
      {tried && <TrialResult tried={tried} data={data} />}
      <ConfirmDialog
        open={asksDelete}
        onOpenChange={setAsksDelete}
        title="Eliminar esta regra?"
        description="Os movimentos que já têm categoria não mudam. Não é possível desfazer."
        confirmLabel="Eliminar"
        destructive
        onConfirm={() =>
          void attempt(async () => {
            await deleteRule(id);
            showNotice('Regra eliminada.');
          })
        }
      />
    </form>
  );
}

/** What the rule would decide in the latest transactions. Nothing is stored (RF-FIN-26). */
function TrialResult({ tried, data }: { tried: Rule; data: Data }) {
  const { data: latest, failed } = useLive(latestTransactions);
  if (!latest) {
    return (
      <p role="status" className="text-muted-foreground text-sm">
        {failed ? 'Não foi possível ler os movimentos. Verifique a ligação.' : 'A testar…'}
      </p>
    );
  }
  const { decided, lost, conflicts } = tryRule(tried, data.rules.list, latest.list, kindOf(data.categories));
  const nameOf = (id: string | undefined) => (id === undefined ? UNCATEGORIZED_LABEL : (data.categories.find(id)?.name ?? '—'));
  const target = nameOf(tried.value.categoryId);
  return (
    <section aria-label="Resultado do teste" className="space-y-3 rounded-lg border p-4">
      <div role="status" className="space-y-1 text-sm">
        <p className="font-medium">
          {decided.length === 0
            ? `Não decidia nenhum dos últimos ${LATEST} movimentos.`
            : `Decidia ${counted(decided.length, 'movimento', 'movimentos')} dos últimos ${LATEST}.`}
        </p>
        {lost > 0 && <p>{lost === 1 ? 'Outro também serve, mas é decidido' : `Outros ${lost} também servem, mas são decididos`} por outra regra.</p>}
        {conflicts.length > 0 && (
          <p>
            {conflicts.length === 1 ? 'Outra regra apanha' : 'Outras regras apanham'} os mesmos movimentos:{' '}
            {conflicts.map(({ value }) => `${ruleTitle(value, data.all)} → ${nameOf(value.categoryId)}`).join('; ')}. Ganha a que estiver mais acima na lista.
          </p>
        )}
        <p className="text-muted-foreground">É só um teste: nenhum movimento muda.</p>
      </div>
      {decided.length > 0 && (
        <ul className="max-h-80 divide-y overflow-y-auto rounded-md border" tabIndex={0} aria-label="Movimentos que a regra decidia">
          {decided.map(({ id, value }) => (
            <ChangeRow
              key={id}
              transaction={{ id, value }}
              text={value.categoryId === tried.value.categoryId ? `· já é ${target}` : `· ${nameOf(value.categoryId)} → ${target}`}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

const Waiting = ({ failed }: { failed: boolean }) => (
  <p className="text-muted-foreground text-sm">
    {failed ? 'Não foi possível ler os dados. Verifique a ligação e volte a abrir a página.' : 'A carregar…'}
  </p>
);
