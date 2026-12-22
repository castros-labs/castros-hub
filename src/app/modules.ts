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

const LAST_ROUTE_KEY = 'castros.lastRoutes';
const LAST_MODULE_KEY = 'castros.lastModule';

export function moduleOf(pathname: string): HubModule | undefined {
  return MODULES.find((m) => pathname === m.path || pathname.startsWith(`${m.path}/`));
}

function lastRoutes(): Partial<Record<ModuleId, string>> {
  try {
    return JSON.parse(localStorage.getItem(LAST_ROUTE_KEY) ?? '{}') as Partial<Record<ModuleId, string>>;
  } catch {
    return {};
  }
}

/** Remembers a visited location (path + search) under its module. */
export function rememberRoute(pathname: string, search: string): void {
  const module = moduleOf(pathname);
  if (!module) return;
  localStorage.setItem(LAST_ROUTE_KEY, JSON.stringify({ ...lastRoutes(), [module.id]: pathname + search }));
  localStorage.setItem(LAST_MODULE_KEY, module.id);
}

export function lastRouteOf(module: HubModule): string {
  const route = lastRoutes()[module.id];
  return route && moduleOf(route.split('?')[0] ?? '')?.id === module.id ? route : module.path;
}

/** Where "/" goes: the last module used on this device, at its last route. */
export function startRoute(): string {
  const id = localStorage.getItem(LAST_MODULE_KEY);
  const module = MODULES.find((m) => m.id === id) ?? MODULES[0];
  return module ? lastRouteOf(module) : '/finance';
}
