import type { ReactNode } from 'react';
import { LoadingScreen, LoginScreen, NoAccessScreen } from './screens.tsx';
import { useSession } from './session.ts';

/** Renders the app only for the owner. Nothing that reads data is mounted before the claim check. */
export function SessionGate({ children }: { children: ReactNode }) {
  const session = useSession();
  switch (session.status) {
    case 'loading':
    case 'checking':
      return <LoadingScreen />;
    case 'signedOut':
      return <LoginScreen message={session.message} />;
    case 'noAccess':
      return <NoAccessScreen email={session.email} />;
    case 'active':
      return children;
  }
}
