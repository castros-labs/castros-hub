// What the pages about the rules share.
import type {
  FinanceCategory,
  FinanceCategoryKind,
  FinanceCategoryRule,
  FinanceEntity,
  FinanceRuleKind,
} from '../../../contracts/index.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { TYPE_LABELS } from '../texts.tsx';

/** In the order they count: the first level that knows the transaction decides. */
export const KIND_LABELS: Record<FinanceRuleKind, string> = {
  entityKeyword: 'Comerciante com palavra',
  globalKeyword: 'Palavra em qualquer comerciante',
  entityType: 'Comerciante, sempre',
};

type EntityNames = Pick<Docs<FinanceEntity>, 'find'>;

/** What the rule looks for. */
export function ruleTitle({ entityId, keyword }: FinanceCategoryRule, entities: EntityNames | undefined): string {
  const entity = entityId === undefined ? undefined : (entities?.find(entityId)?.name ?? '—');
  return [entity, keyword !== undefined && `«${keyword}»`].filter(Boolean).join(' · ');
}

export const typeText = ({ transactionType }: FinanceCategoryRule) =>
  transactionType === undefined ? 'Despesas e receitas' : TYPE_LABELS[transactionType];

/** An archived category is not given to anything new, so its rules do not count. */
export const kindOf =
  (categories: Docs<FinanceCategory>) =>
  (id: string): FinanceCategoryKind | undefined => {
    const category = categories.find(id);
    return category?.archived === false ? category.kind : undefined;
  };

export const SHORT_HINT = 'Com menos de 3 letras, a regra apanha palavras a mais.';
