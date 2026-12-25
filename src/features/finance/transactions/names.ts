import type { FinanceAccount, FinanceCardStatement, FinanceCategory, FinanceThirdParty } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import type { Doc, Docs } from '../data/documents.ts';
import { accounts, cardStatements, categories, thirdParties } from '../data/finance.ts';

type Option = readonly [id: string, name: string];

export type LedgerNames = {
  /** False until the categories are known. */
  isReady: boolean;
  account: (id: string | undefined) => FinanceAccount | undefined;
  category: (id: string | undefined) => FinanceCategory | undefined;
  thirdParty: (id: string | undefined) => FinanceThirdParty | undefined;
  statements: Docs<FinanceCardStatement> | undefined;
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
  return {
    isReady: allCategories !== undefined,
    account: (id) => allAccounts?.find(id),
    category: (id) => allCategories?.find(id),
    thirdParty: (id) => people?.find(id),
    statements,
    accountOptions: options(allAccounts),
    categoryOptions: options(allCategories),
    thirdPartyOptions: options(people),
  };
}
