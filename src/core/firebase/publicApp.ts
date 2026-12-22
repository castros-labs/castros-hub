// Second Firebase app: the project of the public site (ADR-0015), with its own Auth and Firestore (RF-HUB-44).
// The Site module only exists where this project is configured.
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import { EMULATOR_HOST, usingEmulators } from './app.ts';

const env = import.meta.env;

function options(): FirebaseOptions | undefined {
  if (usingEmulators) {
    const projectId = 'demo-castros-public';
    return { apiKey: 'demo-api-key', projectId, appId: projectId };
  }
  const config = {
    apiKey: env.VITE_PUBLIC_FIREBASE_API_KEY,
    projectId: env.VITE_PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.VITE_PUBLIC_FIREBASE_APP_ID,
  };
  return config.apiKey && config.projectId && config.appId ? config : undefined;
}

const config = options();

export const publicApp = config && initializeApp(config, 'public');

/**
 * Not getAuth(): that one also prepares the Google window, whose frame the CSP of the Hub does not allow for this
 * project. The credential comes from the sign-in of the private project, so no window is needed here.
 */
export const publicAuth: Auth | undefined =
  publicApp && initializeAuth(publicApp, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
if (publicAuth && usingEmulators) {
  // Ports of firebase/public/firebase.json
  connectAuthEmulator(publicAuth, `http://${EMULATOR_HOST}:9199`, { disableWarnings: true });
}
