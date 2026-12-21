import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './app/theme.ts';
import { LoadingScreen } from './core/auth/screens.tsx';
import { SessionGate } from './core/auth/SessionGate.tsx';
import { getSession, startSession, subscribeSession } from './core/auth/session.ts';
import './index.css';

// The signed-in app (router, modules, Firestore) is fetched as soon as a user is being checked.
const loadApp = () => import('./app/App.tsx');
const App = lazy(loadApp);
const unsubscribe = subscribeSession(() => {
  if (getSession().status === 'checking') {
    void loadApp();
    unsubscribe();
  }
});

startSession();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

createRoot(root).render(
  <StrictMode>
    <SessionGate>
      <Suspense fallback={<LoadingScreen />}>
        <App />
      </Suspense>
    </SessionGate>
  </StrictMode>,
);
