import { defaultParseSearch, Link, useRouterState } from '@tanstack/react-router';
import { cn } from '../components/cn.ts';
import { lastRouteOf, moduleOf, MODULES } from './modules.ts';

/** Finance / Tech / Test / Site, each with its accent colour. Switching keeps the module's last route (RF-HUB-06). */
export function ModuleSwitcher({ className }: { className?: string }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = moduleOf(pathname)?.id;
  return (
    <nav aria-label="Módulos" className={className}>
      <ul className="flex h-full items-stretch">
        {MODULES.map((m) => {
          const active = m.id === current;
          // Link takes the path and the search apart: a "?…" inside `to` would be dropped.
          const [path = m.path, query] = lastRouteOf(m).split('?', 2);
          return (
            <li key={m.id} data-module={m.id} className="flex flex-1">
              <Link
                to={path}
                search={query ? defaultParseSearch(`?${query}`) : {}}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex flex-1 items-center justify-center border-b-2 px-4 text-sm font-medium transition-colors',
                  'hover:text-foreground focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
                  active ? 'border-module text-module' : 'text-muted-foreground border-transparent',
                )}
              >
                {m.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
