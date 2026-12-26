// What the setup wizard creates, with fixed ids: the app has the same documents (contracts/seed).
import { z } from 'zod';
import categories from '../../../contracts/seed/finance-categories.json';
import rules from '../../../contracts/seed/finance-category-rules.json';
import { FinanceCategoryRuleSchema, FinanceCategorySchema, type FinanceCategory, type FinanceCategoryRule } from '../../contracts/index.ts';

/** The 23 categories (RF-FIN-07). */
export const INITIAL_CATEGORIES: ReadonlyMap<string, FinanceCategory> = new Map(
  Object.entries(z.record(z.string(), FinanceCategorySchema).parse(categories.items)),
);

/** The 13 optional rules with generic words (RF-FIN-21). */
export const STARTER_RULES: ReadonlyMap<string, FinanceCategoryRule> = new Map(
  Object.entries(z.record(z.string(), FinanceCategoryRuleSchema).parse(rules.items)),
);
