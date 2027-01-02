import { createRootRoute, createRoute, createRouter, Navigate, redirect } from '@tanstack/react-router';
import { Layout } from './Layout.tsx';
import {
  dashboardSearch,
  entitiesSearch,
  newAccountSearch,
  newRecurringSearch,
  newRuleSearch,
  newTransactionSearch,
  rulesSearch,
  transactionsSearch,
} from '../features/finance/search.ts';
import {
  accountsSearch,
  benchSearch,
  claimsSearch,
  clientsSearch,
  dashboardSearch as techDashboardSearch,
  intakeSearch,
  priceSearch,
  pricesSearch,
} from '../features/tech/search.ts';
import { auditSearch } from '../features/audit/search.ts';
import { MODULES, rememberRoute } from './modules.ts';
import { SettingsPage } from './SettingsPage.tsx';

const rootRoute = createRootRoute({
  component: Layout,
  notFoundComponent: () => <Navigate to="/" replace />,
});

// "Hoje" (RF-HUB-41): the Hub always opens here.
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
}).lazy(() => import('./TodayPage.tsx').then((m) => m.Route));

// Lazy chunks per module (RF-HUB-06).
const financeRoute = createRoute({ getParentRoute: () => rootRoute, path: '/finance' }).lazy(() =>
  import('../features/finance/route.tsx').then((m) => m.Route),
);
const dashboardRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/',
  validateSearch: dashboardSearch,
}).lazy(() => import('../features/finance/dashboard/DashboardPage.tsx').then((m) => m.Route));
const transactionsRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/movimentos',
  validateSearch: transactionsSearch,
}).lazy(() => import('../features/finance/transactions/TransactionsPage.tsx').then((m) => m.Route));
const newTransactionRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/movimentos/novo',
  validateSearch: newTransactionSearch,
}).lazy(() => import('../features/finance/transactions/TransactionFormPage.tsx').then((m) => m.NewRoute));
const editTransactionRoute = createRoute({ getParentRoute: () => financeRoute, path: '/movimentos/$id/editar' }).lazy(() =>
  import('../features/finance/transactions/TransactionFormPage.tsx').then((m) => m.EditRoute),
);
const entitiesRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/entidades',
  validateSearch: entitiesSearch,
}).lazy(() => import('../features/finance/entities/EntitiesPage.tsx').then((m) => m.Route));
const entityRoute = createRoute({ getParentRoute: () => financeRoute, path: '/entidades/$id' }).lazy(() =>
  import('../features/finance/entities/EntityPage.tsx').then((m) => m.Route),
);
const rulesRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/regras',
  validateSearch: rulesSearch,
}).lazy(() => import('../features/finance/rules/RulesPage.tsx').then((m) => m.Route));
const newRuleRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/regras/nova',
  validateSearch: newRuleSearch,
}).lazy(() => import('../features/finance/rules/RuleFormPage.tsx').then((m) => m.NewRoute));
const ruleRoute = createRoute({ getParentRoute: () => financeRoute, path: '/regras/$id' }).lazy(() =>
  import('../features/finance/rules/RuleFormPage.tsx').then((m) => m.EditRoute),
);
const recurringListRoute = createRoute({ getParentRoute: () => financeRoute, path: '/recorrentes' }).lazy(() =>
  import('../features/finance/recurring/RecurringListPage.tsx').then((m) => m.Route),
);
const newRecurringRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/recorrentes/novo',
  validateSearch: newRecurringSearch,
}).lazy(() => import('../features/finance/recurring/RecurringFormPage.tsx').then((m) => m.NewRoute));
const recurringRoute = createRoute({ getParentRoute: () => financeRoute, path: '/recorrentes/$id' }).lazy(() =>
  import('../features/finance/recurring/RecurringPage.tsx').then((m) => m.Route),
);
const editRecurringRoute = createRoute({ getParentRoute: () => financeRoute, path: '/recorrentes/$id/editar' }).lazy(() =>
  import('../features/finance/recurring/RecurringFormPage.tsx').then((m) => m.EditRoute),
);
const thirdPartiesRoute = createRoute({ getParentRoute: () => financeRoute, path: '/terceiros' }).lazy(() =>
  import('../features/finance/third-parties/ThirdPartiesPage.tsx').then((m) => m.Route),
);
const newThirdPartyRoute = createRoute({ getParentRoute: () => financeRoute, path: '/terceiros/nova' }).lazy(() =>
  import('../features/finance/third-parties/ThirdPartyFormPage.tsx').then((m) => m.NewRoute),
);
const thirdPartyRoute = createRoute({ getParentRoute: () => financeRoute, path: '/terceiros/$id' }).lazy(() =>
  import('../features/finance/third-parties/ThirdPartyPage.tsx').then((m) => m.Route),
);
const editThirdPartyRoute = createRoute({ getParentRoute: () => financeRoute, path: '/terceiros/$id/editar' }).lazy(() =>
  import('../features/finance/third-parties/ThirdPartyFormPage.tsx').then((m) => m.EditRoute),
);
const settlementRoute = createRoute({ getParentRoute: () => financeRoute, path: '/terceiros/$id/acerto' }).lazy(() =>
  import('../features/finance/third-parties/SettlementPage.tsx').then((m) => m.Route),
);
const accountsRoute = createRoute({ getParentRoute: () => financeRoute, path: '/contas' }).lazy(() =>
  import('../features/finance/accounts/AccountsPage.tsx').then((m) => m.Route),
);
const accountRoute = createRoute({ getParentRoute: () => financeRoute, path: '/contas/$id' }).lazy(() =>
  import('../features/finance/accounts/AccountPage.tsx').then((m) => m.Route),
);
const editAccountRoute = createRoute({ getParentRoute: () => financeRoute, path: '/contas/$id/editar' }).lazy(() =>
  import('../features/finance/accounts/AccountFormPage.tsx').then((m) => m.EditRoute),
);
const financeSettingsRoute = createRoute({ getParentRoute: () => financeRoute, path: '/definicoes' }).lazy(() =>
  import('../features/finance/settings/FinanceSettingsPage.tsx').then((m) => m.Route),
);
const setupRoute = createRoute({ getParentRoute: () => financeRoute, path: '/configuracao' }).lazy(() =>
  import('../features/finance/onboarding/OnboardingPage.tsx').then((m) => m.Route),
);
const methodsRoute = createRoute({ getParentRoute: () => financeRoute, path: '/metodos' }).lazy(() =>
  import('../features/finance/methods/MethodsPage.tsx').then((m) => m.Route),
);
const newMethodRoute = createRoute({ getParentRoute: () => financeRoute, path: '/metodos/novo' }).lazy(() =>
  import('../features/finance/methods/MethodFormPage.tsx').then((m) => m.NewRoute),
);
const methodRoute = createRoute({ getParentRoute: () => financeRoute, path: '/metodos/$id' }).lazy(() =>
  import('../features/finance/methods/MethodFormPage.tsx').then((m) => m.EditRoute),
);
const categoriesRoute = createRoute({ getParentRoute: () => financeRoute, path: '/categorias' }).lazy(() =>
  import('../features/finance/categories/CategoriesPage.tsx').then((m) => m.Route),
);
const newCategoryRoute = createRoute({ getParentRoute: () => financeRoute, path: '/categorias/nova' }).lazy(() =>
  import('../features/finance/categories/CategoryFormPage.tsx').then((m) => m.NewRoute),
);
const categoryRoute = createRoute({ getParentRoute: () => financeRoute, path: '/categorias/$id' }).lazy(() =>
  import('../features/finance/categories/CategoryFormPage.tsx').then((m) => m.EditRoute),
);
const starterRulesRoute = createRoute({ getParentRoute: () => financeRoute, path: '/regras/iniciais' }).lazy(() =>
  import('../features/finance/rules/StarterRulesPage.tsx').then((m) => m.Route),
);
const newAccountRoute = createRoute({
  getParentRoute: () => financeRoute,
  path: '/contas/nova',
  validateSearch: newAccountSearch,
}).lazy(() => import('../features/finance/accounts/AccountFormPage.tsx').then((m) => m.NewRoute));
const techRoute = createRoute({ getParentRoute: () => rootRoute, path: '/tech' }).lazy(() =>
  import('../features/tech/route.tsx').then((m) => m.Route),
);
const benchRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/',
  validateSearch: benchSearch,
}).lazy(() => import('../features/tech/bench/BenchPage.tsx').then((m) => m.Route));
const intakeRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/reparacoes/nova',
  validateSearch: intakeSearch,
}).lazy(() => import('../features/tech/intake/IntakePage.tsx').then((m) => m.Route));
const editWorkOrderRoute = createRoute({ getParentRoute: () => techRoute, path: '/reparacoes/$id/editar' }).lazy(() =>
  import('../features/tech/workorders/WorkOrderFormPage.tsx').then((m) => m.Route),
);
const quoteRoute = createRoute({ getParentRoute: () => techRoute, path: '/reparacoes/$id/orcamento' }).lazy(() =>
  import('../features/tech/quote/QuotePage.tsx').then((m) => m.Route),
);
const editClientRoute = createRoute({ getParentRoute: () => techRoute, path: '/clientes/$id/editar' }).lazy(() =>
  import('../features/tech/clients/ClientFormPage.tsx').then((m) => m.Route),
);
const editDeviceRoute = createRoute({ getParentRoute: () => techRoute, path: '/equipamentos/$id/editar' }).lazy(() =>
  import('../features/tech/devices/DeviceFormPage.tsx').then((m) => m.Route),
);
const workOrderRoute = createRoute({ getParentRoute: () => techRoute, path: '/reparacoes/$id' }).lazy(() =>
  import('../features/tech/workorders/WorkOrderPage.tsx').then((m) => m.Route),
);
const clientsRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/clientes',
  validateSearch: clientsSearch,
}).lazy(() => import('../features/tech/clients/ClientsPage.tsx').then((m) => m.Route));
const clientRoute = createRoute({ getParentRoute: () => techRoute, path: '/clientes/$id' }).lazy(() =>
  import('../features/tech/clients/ClientPage.tsx').then((m) => m.Route),
);
const deviceRoute = createRoute({ getParentRoute: () => techRoute, path: '/equipamentos/$id' }).lazy(() =>
  import('../features/tech/devices/DevicePage.tsx').then((m) => m.Route),
);
const claimsRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/reclamacoes',
  validateSearch: claimsSearch,
}).lazy(() => import('../features/tech/claims/ClaimsPage.tsx').then((m) => m.Route));
const suppliersRoute = createRoute({ getParentRoute: () => techRoute, path: '/fornecedores' }).lazy(() =>
  import('../features/tech/suppliers/SuppliersPage.tsx').then((m) => m.Route),
);
const newSupplierRoute = createRoute({ getParentRoute: () => techRoute, path: '/fornecedores/novo' }).lazy(() =>
  import('../features/tech/suppliers/SupplierFormPage.tsx').then((m) => m.NewRoute),
);
const supplierRoute = createRoute({ getParentRoute: () => techRoute, path: '/fornecedores/$id' }).lazy(() =>
  import('../features/tech/suppliers/SupplierFormPage.tsx').then((m) => m.Route),
);
const pricesRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/precos',
  validateSearch: pricesSearch,
}).lazy(() => import('../features/tech/prices/PricesPage.tsx').then((m) => m.Route));
const priceRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/precos/ver',
  validateSearch: priceSearch,
}).lazy(() => import('../features/tech/prices/PricePage.tsx').then((m) => m.Route));
const techDashboardRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/painel',
  validateSearch: techDashboardSearch,
}).lazy(() => import('../features/tech/dashboard/DashboardPage.tsx').then((m) => m.Route));
const techAccountsRoute = createRoute({
  getParentRoute: () => techRoute,
  path: '/painel/contas',
  validateSearch: accountsSearch,
}).lazy(() => import('../features/tech/dashboard/AccountsPage.tsx').then((m) => m.Route));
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
const backupRoute = createRoute({ getParentRoute: () => rootRoute, path: '/definicoes/copia' }).lazy(() =>
  import('../features/backup/BackupPage.tsx').then((m) => m.Route),
);
const auditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/definicoes/registo',
  validateSearch: auditSearch,
}).lazy(() => import('../features/audit/AuditPage.tsx').then((m) => m.Route));

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    financeRoute.addChildren([
      dashboardRoute,
      transactionsRoute,
      newTransactionRoute,
      editTransactionRoute,
      entitiesRoute,
      entityRoute,
      rulesRoute,
      newRuleRoute,
      ruleRoute,
      recurringListRoute,
      newRecurringRoute,
      recurringRoute,
      editRecurringRoute,
      thirdPartiesRoute,
      newThirdPartyRoute,
      thirdPartyRoute,
      editThirdPartyRoute,
      settlementRoute,
      accountsRoute,
      accountRoute,
      editAccountRoute,
      financeSettingsRoute,
      setupRoute,
      methodsRoute,
      newMethodRoute,
      methodRoute,
      categoriesRoute,
      newCategoryRoute,
      categoryRoute,
      starterRulesRoute,
      newAccountRoute,
    ]),
    techRoute.addChildren([
      benchRoute,
      intakeRoute,
      editWorkOrderRoute,
      quoteRoute,
      editClientRoute,
      editDeviceRoute,
      workOrderRoute,
      clientsRoute,
      clientRoute,
      deviceRoute,
      claimsRoute,
      suppliersRoute,
      newSupplierRoute,
      supplierRoute,
      pricesRoute,
      priceRoute,
      techDashboardRoute,
      techAccountsRoute,
    ]),
    testRoute,
    siteRoute,
    settingsRoute,
    backupRoute,
    auditRoute,
  ]),
  defaultPreload: 'intent',
});

router.subscribe('onResolved', ({ toLocation }) => rememberRoute(toLocation.pathname, toLocation.searchStr));

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
