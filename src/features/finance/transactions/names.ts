import type { FinanceAccount, FinanceCardStatement, FinanceCategory, FinancePaymentMethod, FinanceThirdParty } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import type { Doc, Docs } from '../../../core/firebase/documents.ts';
import { accounts, cardStatements, categories, paymentMethods, thirdParties } from '../data/finance.ts';

type Option = readonly [id: string, name: string];

export type LedgerNames = {
  /** False until the categories are known. */
  isReady: boolean;
  /** False until every name is known. */
  isComplete: boolean;
  account: (id: string | undefined) => FinanceAccount | undefined;
  category: (id: string | undefined) => FinanceCategory | undefined;
  method: (id: string | undefined) => FinancePaymentMethod | undefined;
  thirdParty: (id: string | undefined) => FinanceThirdParty | undefined;
  statements: Docs<FinanceCardStatement> | undefined;
  categories: readonly Doc<FinanceCategory>[];
  people: readonly Doc<FinanceThirdParty>[];
  accountOptions: Option[];
  categoryOptions: Option[];
  thirdPartyOptions: Option[];
};

const options = (docs: Docs<{ name: string }> | undefined): Option[] =>
  (docs?.list ?? []).map(({ id, value }: Doc<{ name: string }>) => [id, value.name]);

/** What the ids of a transaction mean. Archived ones too: old transactions still use them. */
export function useNames(): LedgerNames {
  const { data: allAccounts } = useLive(accounts);
  const { data: allCategories } = useLive(categories);
  const { data: people } = useLive(thirdParties);
  const { data: statements } = useLive(cardStatements);
  const { data: methods } = useLive(paymentMethods);
  return {
    isReady: allCategories !== undefined,
    isComplete: [allAccounts, allCategories, people, methods].every((docs) => docs !== undefined),
    account: (id) => allAccounts?.find(id),
    category: (id) => allCategories?.find(id),
    method: (id) => methods?.find(id),
    thirdParty: (id) => people?.find(id),
    statements,
    categories: allCategories?.list ?? [],
    people: people?.list ?? [],
    accountOptions: options(allAccounts),
    categoryOptions: options(allCategories),
    thirdPartyOptions: options(people),
  };
}
