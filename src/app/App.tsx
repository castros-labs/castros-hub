// The signed-in app: a chunk of its own, loaded only after the owner check, with Firestore (RNF-05).
import { RouterProvider } from '@tanstack/react-router';
import { useEffect } from 'react';
import { watchSettings } from '../core/settings/settings.ts';
import { router } from './router.tsx';

export default function App() {
  useEffect(() => watchSettings(), []);
  return <RouterProvider router={router} />;
}
