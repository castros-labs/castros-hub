import { Link } from '@tanstack/react-router';
import type { FinanceAccount } from '../../../contracts/index.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { ACCOUNT_LABELS } from '../texts.tsx';

export const accountDetail = ({ type, institution }: FinanceAccount) => [ACCOUNT_LABELS[type], institution].filter(Boolean).join(' · ');

/** The colour of the account, which only helps to find it: the name says which one it is. */
export const Dot = ({ color }: { color: string | undefined }) => (
  <span aria-hidden className="size-2.5 shrink-0 rounded-full border" style={color ? { backgroundColor: color, borderColor: color } : undefined} />
);

/** An account in a list: opens its page, or the form. */
export function AccountRow({ account: { id, value }, amount, opensForm = false }: { account: Doc<FinanceAccount>; amount: string; opensForm?: boolean }) {
  return (
    <Link
      to={opensForm ? '/finance/contas/$id/editar' : '/finance/contas/$id'}
      params={{ id }}
      className="hover:bg-accent focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 rounded-md px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px]"
    >
      <Dot color={value.color} />
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{value.name}</span>
        <span className="text-muted-foreground block text-xs break-words">{accountDetail(value)}</span>
      </span>
      <span className="font-medium whitespace-nowrap tabular-nums">{amount}</span>
    </Link>
  );
}
