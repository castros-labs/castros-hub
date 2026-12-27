import { Link } from '@tanstack/react-router';
import type { FinanceAccount, FinancePaymentMethod } from '../../../contracts/index.ts';
import type { Doc, Docs } from '../../../core/firebase/documents.ts';
import { METHOD_LABELS } from '../texts.tsx';

/** A payment method in a list, with the account it debits. */
export function MethodRow({ method: { id, value }, accounts, isDefault }: { method: Doc<FinancePaymentMethod>; accounts: Docs<FinanceAccount> | undefined; isDefault: boolean }) {
  return (
    <Link
      to="/finance/metodos/$id"
      params={{ id }}
      className="hover:bg-accent focus-visible:ring-ring/50 min-w-0 flex-1 rounded-md px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px]"
    >
      <span className="block font-medium break-words">{value.name}</span>
      <span className="text-muted-foreground block text-xs break-words">
        {[METHOD_LABELS[value.kind], accounts?.find(value.accountId)?.name, value.roundUp?.enabled && 'Round Up', isDefault && 'predefinido'].filter(Boolean).join(' · ')}
      </span>
    </Link>
  );
}
