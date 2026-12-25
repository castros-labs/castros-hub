import { defaultParseSearch, Link, useRouterState } from '@tanstack/react-router';
import { cn } from '../components/cn.ts';
import { lastRouteOf, moduleOf, MODULES } from './modules.ts';

const tab = cn(
  'text-muted-foreground flex flex-1 items-center justify-center border-b-2 border-transparent px-2 text-sm font-medium transition-colors sm:px-4',
  'hover:text-foreground focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
  'aria-[current=page]:border-module aria-[current=page]:text-module',
);

/** Hoje, then Finance / Tech / Test / Site, each with its accent colour. Switching keeps the module's last route (RF-HUB-06). */
export function ModuleSwitcher({ className }: { className?: string }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const current = moduleOf(pathname)?.id;
  return (
    <nav aria-label="Módulos" className={className}>
      <ul className="flex h-full items-stretch">
        <li className="flex flex-1">
          <Link to="/" activeOptions={{ exact: true }} className={tab}>
            Hoje
          </Link>
        </li>
        {MODULES.map((m) => {
          // Link takes the path and the search apart: a "?…" inside `to` would be dropped.
          const [path = m.path, query] = lastRouteOf(m).split('?', 2);
          return (
            <li key={m.id} data-module={m.id} className="flex flex-1">
              <Link
                to={path}
                search={query ? defaultParseSearch(`?${query}`) : {}}
                aria-current={m.id === current ? 'page' : undefined}
                className={tab}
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
