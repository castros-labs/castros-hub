// RF-HUB-02 · runbooks RB-01 / RB-02. Sets {owner: true} on the owner's Google account, or {role: "bot"} on the
// CI bot user (--bot). Idempotent: nothing changes, and nothing is logged, when the claim is already there.
//
//   node scripts/admin/set-owner-claim.ts --project castros-labs-prod --email <owner@gmail.com>
//   node scripts/admin/set-owner-claim.ts --project castros-labs-dev --email <bot e-mail> --bot
//   node scripts/admin/set-owner-claim.ts --emulator --email <test account>
import { parseArgs } from 'node:util';
import { audit, connect, fail } from './admin.ts';

const { values } = parseArgs({
  options: {
    project: { type: 'string' },
    email: { type: 'string' },
    bot: { type: 'boolean', default: false },
    emulator: { type: 'boolean', default: false },
  },
});

if (!values.email) fail('--email is required.');
const { auth, projectId } = connect(values.project, values.emulator);

const user = await auth.getUserByEmail(values.email).catch(() => fail(`No user with that e-mail in ${projectId}.`));
const providers = user.providerData.map((p) => p.providerId);
const needed = values.bot ? 'password' : 'google.com';
if (!providers.includes(needed)) {
  fail(`That account does not sign in with ${needed} (it has: ${providers.join(', ') || 'none'}). The rules require ${needed}.`);
}

// owner and bot are exclusive identities.
const { owner: _owner, role: _role, ...others } = user.customClaims ?? {};
const wanted = values.bot ? { ...others, role: 'bot' } : { ...others, owner: true };
const current = user.customClaims ?? {};
const unchanged = values.bot ? current.role === 'bot' && !('owner' in current) : current.owner === true && !('role' in current);

if (unchanged) {
  console.log(`✓ ${projectId}: the ${values.bot ? 'bot' : 'owner'} claim is already set. Nothing changed.`);
  process.exit(0);
}

await auth.setCustomUserClaims(user.uid, wanted);
await audit('ownerClaim', `auth/users/${user.uid}`, values.bot ? 'Claim role=bot definida' : 'Claim owner definida');
console.log(`✓ ${projectId}: ${values.bot ? 'role=bot' : 'owner=true'} set. Sign out and back in for the claim to apply.`);
if (!values.emulator) console.log('  Now delete the temporary key, in the console and on disk (RB-01 step 4).');
