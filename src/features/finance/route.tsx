import { createLazyRoute, Link, Outlet } from '@tanstack/react-router';
import { cn } from '../../components/cn.ts';
import { FreshnessLabel } from './FreshnessLabel.tsx';

export const Route = createLazyRoute('/finance')({ component: FinanceLayout });

const tab = cn(
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-[3px]',
  'aria-[current=page]:bg-accent aria-[current=page]:text-foreground',
);

function FinanceLayout() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Finance" className="-ml-3 flex gap-1">
          <Link to="/finance" activeOptions={{ exact: true, includeSearch: false }} className={tab}>
            Painel
          </Link>
          <Link to="/finance/movimentos" activeOptions={{ includeSearch: false }} className={tab}>
            Movimentos
          </Link>
          <Link to="/finance/entidades" activeOptions={{ includeSearch: false }} className={tab}>
            Entidades
          </Link>
        </nav>
        <FreshnessLabel />
      </div>
      <Outlet />
    </div>
  );
}
