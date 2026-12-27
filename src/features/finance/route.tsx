import { createLazyRoute, Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { cn } from '../../components/cn.ts';
import { FreshnessLabel } from '../../core/FreshnessLabel.tsx';
import { useShortcuts } from '../../core/shortcuts.ts';

export const Route = createLazyRoute('/finance')({ component: FinanceLayout });

const tab = cn(
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-[3px]',
  'aria-[current=page]:bg-accent aria-[current=page]:text-foreground',
);

/** Pages that are reached from "Definições". */
const IN_SETTINGS = /^\/finance\/(definicoes|metodos|categorias|regras|configuracao)(\/|$)/;

function FinanceLayout() {
  const navigate = useNavigate();
  useShortcuts({
    keys: { n: () => void navigate({ to: '/finance/movimentos/novo' }) },
    go: { d: () => void navigate({ to: '/finance' }), m: () => void navigate({ to: '/finance/movimentos' }) },
    openSearch: () => navigate({ to: '/finance/movimentos' }),
  });
  const isInSettings = useLocation({ select: ({ pathname }) => IN_SETTINGS.test(pathname) });
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Finance" className="-ml-3 flex flex-wrap gap-1">
          <Link to="/finance" activeOptions={{ exact: true, includeSearch: false }} title="Teclas G D" className={tab}>
            Painel
          </Link>
          <Link to="/finance/movimentos" activeOptions={{ includeSearch: false }} title="Teclas G M" className={tab}>
            Movimentos
          </Link>
          <Link to="/finance/contas" activeOptions={{ includeSearch: false }} className={tab}>
            Contas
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
          <Link to="/finance/definicoes" className={cn(tab, isInSettings && 'bg-accent text-foreground')}>
            Definições
          </Link>
        </nav>
        <FreshnessLabel domain="finance" />
      </div>
      <Outlet />
    </div>
  );
}
