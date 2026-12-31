import { Link, Outlet, useRouterState } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';
import { NoticeBar } from '../components/notice.tsx';
import { moduleOf } from './modules.ts';
import { ModuleSwitcher } from './ModuleSwitcher.tsx';
import { SyncIndicator } from './SyncIndicator.tsx';
import { UserMenu } from './UserMenu.tsx';

// Whatever page is open: with only the Hub in use, what repeats every month has to appear too (RF-FIN-18).
const CreateMonths = lazy(() => import('../features/finance/recurring/CreateMonths.tsx').then((m) => ({ default: m.CreateMonths })));

/** App shell: module switcher on top (bottom bar on narrow screens), menu, and the module page. */
export function Layout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const module = moduleOf(pathname);
  return (
    <div data-module={module?.id} className="flex min-h-dvh flex-col">
      {/* First, so that Tab reaches "Desfazer" from the top of a page. */}
      <NoticeBar />
      <Suspense>
        <CreateMonths />
      </Suspense>
      <header className="bg-background/95 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link to="/" className="text-module font-semibold tracking-tight whitespace-nowrap">
            castro&apos;s hub
          </Link>
          <ModuleSwitcher className="hidden h-full sm:block" />
          <div className="ml-auto flex items-center gap-2">
            <SyncIndicator />
            <UserMenu />
          </div>
        </div>
      </header>
      <main tabIndex={-1} className="flex-1 pb-16 outline-none sm:pb-0">
        <Outlet />
      </main>
      <ModuleSwitcher className="bg-background fixed inset-x-0 bottom-0 z-40 h-14 border-t pb-[env(safe-area-inset-bottom)] sm:hidden" />
    </div>
  );
}
