import { useEffect, type ReactNode } from 'react';
import { watchIdle } from './idle.ts';
import { LoadingScreen, LockScreen, LoginScreen, NoAccessScreen } from './screens.tsx';
import { idleLimitMs, lock, useSession } from './session.ts';

/** Renders the app only for the owner. Nothing that reads data is mounted before the claim check. */
export function SessionGate({ children }: { children: ReactNode }) {
  const session = useSession();
  switch (session.status) {
    case 'loading':
    case 'checking':
      return <LoadingScreen />;
    case 'signingOut':
      return <LoadingScreen label="A terminar sessão…" />;
    case 'signedOut':
      return <LoginScreen message={session.message} />;
    case 'noAccess':
      return <NoAccessScreen email={session.email} />;
    case 'locked':
      return <LockScreen message={session.message} />;
    case 'active':
      return <ActiveSession>{children}</ActiveSession>;
  }
}

function ActiveSession({ children }: { children: ReactNode }) {
  useEffect(() => watchIdle(idleLimitMs, lock), []);
  return children;
}
