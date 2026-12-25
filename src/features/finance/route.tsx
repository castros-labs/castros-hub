import { createLazyRoute, Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { cn } from '../../components/cn.ts';
import { FreshnessLabel } from './FreshnessLabel.tsx';

export const Route = createLazyRoute('/finance')({ component: FinanceLayout });

const tab = cn(
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-[3px]',
  'aria-[current=page]:bg-accent aria-[current=page]:text-foreground',
);

/** N opens a new transaction, unless the owner is typing or something is open over the page. */
function useNewShortcut(): void {
  const navigate = useNavigate();
  useEffect(() => {
    const open = (event: KeyboardEvent) => {
      const { target, key } = event;
      if (key.toLowerCase() !== 'n' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return;
      event.preventDefault();
      void navigate({ to: '/finance/movimentos/novo' });
    };
    document.addEventListener('keydown', open);
    return () => document.removeEventListener('keydown', open);
  }, [navigate]);
}

function FinanceLayout() {
  useNewShortcut();
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Finance" className="-ml-3 flex flex-wrap gap-1">
          <Link to="/finance" activeOptions={{ exact: true, includeSearch: false }} className={tab}>
            Painel
          </Link>
          <Link to="/finance/movimentos" activeOptions={{ includeSearch: false }} className={tab}>
            Movimentos
          </Link>
          <Link to="/finance/recorrentes" activeOptions={{ includeSearch: false }} className={tab}>
            Recorrentes
          </Link>
          <Link to="/finance/terceiros" activeOptions={{ includeSearch: false }} className={tab}>
            Terceiros
          </Link>
          <Link to="/finance/entidades" activeOptions={{ includeSearch: false }} className={tab}>
            Entidades
          </Link>
          <Link to="/finance/regras" activeOptions={{ includeSearch: false }} className={tab}>
            Regras
          </Link>
        </nav>
        <FreshnessLabel />
      </div>
      <Outlet />
    </div>
  );
}
