import { createLazyRoute, Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect } from 'react';
import { cn } from '../../components/cn.ts';
import { FreshnessLabel } from '../../core/FreshnessLabel.tsx';

export const Route = createLazyRoute('/finance')({ component: FinanceLayout });

const tab = cn(
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-md px-3 py-1.5 text-sm font-medium outline-none focus-visible:ring-[3px]',
  'aria-[current=page]:bg-accent aria-[current=page]:text-foreground',
);

/** Pages that are reached from "Definições". */
const IN_SETTINGS = /^\/finance\/(definicoes|metodos|categorias|regras|configuracao)(\/|$)/;

/** How long "G" waits for the second key. */
const SECOND_KEY_MS = 1_500;

function focusSearch(): boolean {
  const search = document.querySelector<HTMLInputElement>('main input[type="search"]');
  search?.focus();
  return search !== null;
}

/** N: new transaction. /: search. G D and G M: Painel and Movimentos. Not while the owner is typing, or something is open over the page. */
function useShortcuts(): void {
  const navigate = useNavigate();
  useEffect(() => {
    let goUntil = 0;
    const pressed = (event: KeyboardEvent) => {
      const { target, key, timeStamp } = event;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"]')) return;
      const isSecond = timeStamp < goUntil;
      // Shift alone comes before "/" in a Portuguese keyboard.
      if (key !== 'Shift') goUntil = 0;
      switch (key.toLowerCase()) {
        case 'n':
          event.preventDefault();
          void navigate({ to: '/finance/movimentos/novo' });
          break;
        case '/':
          event.preventDefault();
          if (!focusSearch()) void navigate({ to: '/finance/movimentos' }).then(() => requestAnimationFrame(focusSearch));
          break;
        case 'g':
          goUntil = timeStamp + SECOND_KEY_MS;
          break;
        case 'd':
          if (isSecond) void navigate({ to: '/finance' });
          break;
        case 'm':
          if (isSecond) void navigate({ to: '/finance/movimentos' });
          break;
      }
    };
    document.addEventListener('keydown', pressed);
    return () => document.removeEventListener('keydown', pressed);
  }, [navigate]);
}

function FinanceLayout() {
  useShortcuts();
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
