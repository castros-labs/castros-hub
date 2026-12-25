// Shared setup of the admin scripts. They run ONLY on the owner's PC (RF-HUB-02, ADR-0006, runbooks RB-01…03),
// never in CI: the Admin SDK bypasses the Firestore rules.
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

export const PROJECTS = ['castros-labs-dev', 'castros-labs-prod', 'castros-labs-public'] as const;
export const EMULATOR_PROJECT = 'demo-castros';

export function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

/**
 * Connects to a real project with the temporary key in GOOGLE_APPLICATION_CREDENTIALS, or, with
 * emulator = true, to the local Emulator Suite (no credentials).
 */
export function connect(project: string | undefined, emulator: boolean): { auth: Auth; projectId: string } {
  if (process.env.CI) fail('Admin scripts never run in CI (ADR-0006).');
  if (emulator) {
    process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099';
    process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
    initializeApp({ projectId: EMULATOR_PROJECT });
    return { auth: getAuth(), projectId: EMULATOR_PROJECT };
  }
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST) {
    fail('Emulator variables are set: unset them, or pass --emulator.');
  }
  if (!project || !(PROJECTS as readonly string[]).includes(project)) {
    fail(`--project must be one of ${PROJECTS.join(', ')}.`);
  }
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    fail('GOOGLE_APPLICATION_CREDENTIALS is not set. Create the temporary key as in runbook RB-01 and delete it afterwards.');
  }
  initializeApp({ credential: applicationDefault(), projectId: project });
  return { auth: getAuth(), projectId: project };
}

export type AuditAction = 'ownerClaim' | 'securitySetting' | 'restore';

/** Appends to audit/main/entries (firestore-schema.md). The summary holds no personal data. */
export async function audit(action: AuditAction, targetPath: string, summary: string): Promise<void> {
  await getFirestore()
    .collection('audit')
    .doc('main')
    .collection('entries')
    .add({ at: FieldValue.serverTimestamp(), app: 'script', action, targetPath, summary, schemaVersion: 1 });
}
