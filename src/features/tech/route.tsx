import { createLazyRoute, Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { cn } from '../../components/cn.ts';
import { FreshnessLabel } from '../../core/FreshnessLabel.tsx';
import { useShortcuts } from '../../core/shortcuts.ts';

export const Route = createLazyRoute('/tech')({ component: TechLayout });

const tab = cn(
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-[3px]',
  'aria-[current=page]:bg-accent aria-[current=page]:text-foreground',
);

function TechLayout() {
  const navigate = useNavigate();
  const path = useLocation({ select: ({ pathname }) => pathname });
  useShortcuts({
    // There it would throw away what was typed.
    keys: { w: () => path !== '/tech/reparacoes/nova' && void navigate({ to: '/tech/reparacoes/nova' }) },
    go: { b: () => void navigate({ to: '/tech' }), d: () => void navigate({ to: '/tech/painel' }) },
    openSearch: () => navigate({ to: '/tech' }),
  });
  // Pages without a tab of their own.
  const at = (prefix: string) => path.startsWith(prefix) && 'bg-accent text-foreground';
  return (
    <div className="mx-auto max-w-[110rem] space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Tech" className="-ml-3 flex flex-wrap gap-1">
          <Link to="/tech" activeOptions={{ exact: true, includeSearch: false }} title="Teclas G B" className={cn(tab, at('/tech/reparacoes'))}>
            Bancada
          </Link>
          <Link to="/tech/clientes" activeOptions={{ includeSearch: false }} className={cn(tab, at('/tech/equipamentos'))}>
            Clientes
          </Link>
          <Link to="/tech/fornecedores" activeOptions={{ includeSearch: false }} className={tab}>
            Fornecedores
          </Link>
          <Link to="/tech/reclamacoes" activeOptions={{ includeSearch: false }} className={tab}>
            Reclamações
          </Link>
          <Link to="/tech/precos" activeOptions={{ includeSearch: false }} className={tab}>
            Preços
          </Link>
          <Link to="/tech/painel" activeOptions={{ includeSearch: false }} title="Teclas G D" className={tab}>
            Painel
          </Link>
        </nav>
        <FreshnessLabel domain="tech" />
      </div>
      <Outlet />
    </div>
  );
}
