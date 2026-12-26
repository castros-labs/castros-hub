import { LAST_ROUTES_KEY } from '../core/auth/session.ts';
import { publicApp } from '../core/firebase/publicApp.ts';

// Hub modules (RF-HUB-06). The last route visited in each module is kept per device.
export type ModuleId = 'finance' | 'tech' | 'test' | 'site';

export type HubModule = { id: ModuleId; label: string; path: `/${ModuleId}` };

export const MODULES: readonly HubModule[] = [
  { id: 'finance', label: 'Finance', path: '/finance' },
  { id: 'tech', label: 'Tech', path: '/tech' },
  { id: 'test', label: 'Test', path: '/test' },
  // Only where the public project is configured (RF-HUB-44)
  ...(publicApp ? [{ id: 'site', label: 'Site', path: '/site' } as const] : []),
];

export function moduleOf(pathname: string): HubModule | undefined {
  return MODULES.find((m) => pathname === m.path || pathname.startsWith(`${m.path}/`));
}

function lastRoutes(): Partial<Record<ModuleId, string>> {
  try {
    return JSON.parse(localStorage.getItem(LAST_ROUTES_KEY) ?? '{}') as Partial<Record<ModuleId, string>>;
  } catch {
    return {};
  }
}

/** Forms are not places to come back to. */
const FORM = /\/(novo|nova|editar|acerto)$|\/(regras|metodos|categorias)\//;

/** Remembers a visited location (path + search) under its module. */
export function rememberRoute(pathname: string, search: string): void {
  const module = moduleOf(pathname);
  if (!module || FORM.test(pathname)) return;
  localStorage.setItem(LAST_ROUTES_KEY, JSON.stringify({ ...lastRoutes(), [module.id]: pathname + search }));
}

export function lastRouteOf(module: HubModule): string {
  const route = lastRoutes()[module.id];
  return route && moduleOf(route.split('?')[0] ?? '')?.id === module.id ? route : module.path;
}
