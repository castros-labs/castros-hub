import { createRootRoute, createRoute, createRouter, redirect } from '@tanstack/react-router';
import { Layout } from './Layout.tsx';
import { MODULES, rememberRoute, startRoute } from './modules.ts';
import { SettingsPage } from './SettingsPage.tsx';

const rootRoute = createRootRoute({
  component: Layout,
  notFoundComponent: () => {
    throw redirect({ href: '/', replace: true });
  },
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ href: startRoute(), replace: true });
  },
});

// One lazy chunk per module (RF-HUB-06).
const financeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/finance' }).lazy(() =>
  import('../features/finance/route.tsx').then((m) => m.Route),
);
const techRoute = createRoute({ getParentRoute: () => rootRoute, path: '/tech' }).lazy(() =>
  import('../features/tech/route.tsx').then((m) => m.Route),
);
const testRoute = createRoute({ getParentRoute: () => rootRoute, path: '/test' }).lazy(() =>
  import('../features/test/route.tsx').then((m) => m.Route),
);
const siteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/site',
  beforeLoad: () => {
    if (!MODULES.some((m) => m.id === 'site')) throw redirect({ href: '/', replace: true });
  },
}).lazy(() => import('../features/site/route.tsx').then((m) => m.Route));

const settingsRoute = createRoute({ getParentRoute: () => rootRoute, path: '/definicoes', component: SettingsPage });

export const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, financeRoute, techRoute, testRoute, siteRoute, settingsRoute]),
  defaultPreload: 'intent',
});

router.subscribe('onResolved', ({ toLocation }) => rememberRoute(toLocation.pathname, toLocation.searchStr));
