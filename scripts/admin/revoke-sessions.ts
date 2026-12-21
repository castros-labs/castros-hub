// RF-HUB-05 · runbook RB-03. Revokes the refresh tokens of the owner account(s): every device must sign in
// again within about an hour (ID token lifetime); the apps wipe their local cache when they notice.
//
//   node scripts/admin/revoke-sessions.ts --project castros-labs-prod
//   node scripts/admin/revoke-sessions.ts --emulator
import { parseArgs } from 'node:util';
import type { UserRecord } from 'firebase-admin/auth';
import { audit, connect, fail } from './admin.ts';

const { values } = parseArgs({
  options: {
    project: { type: 'string' },
    email: { type: 'string' },
    emulator: { type: 'boolean', default: false },
  },
});

const { auth, projectId } = connect(values.project, values.emulator);

async function owners(): Promise<UserRecord[]> {
  if (values.email) return [await auth.getUserByEmail(values.email)];
  const found: UserRecord[] = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    found.push(...page.users.filter((u) => u.customClaims?.owner === true));
    pageToken = page.pageToken;
  } while (pageToken);
  return found;
}

const targets = await owners().catch(() => fail(`Could not find the owner account in ${projectId}.`));
if (targets.length === 0) fail(`No account with the owner claim in ${projectId}.`);

for (const user of targets) {
  await auth.revokeRefreshTokens(user.uid);
  await audit('securitySetting', `auth/users/${user.uid}`, 'Sessões revogadas (revoke-sessions)');
}
console.log(`✓ ${projectId}: sessions revoked for ${targets.length} owner account(s).`);
console.log('  Next: change the Google password and review the account security page (RB-03).');
