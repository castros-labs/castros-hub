import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SessionGate } from './core/auth/SessionGate.tsx';
import { startSession } from './core/auth/session.ts';
import './index.css';

startSession();

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root');

createRoot(root).render(
  <StrictMode>
    <SessionGate>
      <p className="p-6">Castro&apos;s Hub</p>
    </SessionGate>
  </StrictMode>,
);
