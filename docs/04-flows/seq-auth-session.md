# Flow — Authentication, idle lock and revocation

## Sequence — first login, idle lock and remote revocation

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant HUB as Hub PWA
  participant AU as Firebase Auth
  participant FS as Firestore
  participant PC as Owner PC (local script)

  Note over PC,AU: One-time setup
  PC->>AU: set-owner-claim.ts (Admin SDK, local key) → claims {owner: true}
  PC->>FS: audit entry {app: script, action: ownerClaim}

  O->>HUB: Open castros-hub.web.app
  HUB->>AU: signInWithPopup(GoogleAuthProvider)
  AU-->>HUB: user + ID token
  HUB->>HUB: getIdTokenResult() → claims.owner === true and provider == google.com ?
  alt Missing claim
    HUB->>AU: signOut()
    HUB-->>O: "Sem acesso"
  else Owner
    HUB->>FS: Start listeners (persistent cache)
    HUB-->>O: Shell + "Hoje"
  end

  loop Activity tracking
    HUB->>HUB: Reset idle timer on keydown / pointer / focus
  end
  Note over HUB: 30 min without activity
  HUB-->>O: Lock screen (content hidden, cache and queue kept)
  O->>HUB: "Desbloquear"
  HUB->>AU: reauthenticateWithPopup(Google)
  AU-->>HUB: OK → unlock

  Note over O,PC: Lost phone
  O->>PC: revoke-sessions.ts (Admin SDK) → revokeRefreshTokens(uid)
  HUB->>AU: Token refresh (≤ 1 h)
  AU-->>HUB: auth/user-token-expired
  HUB->>HUB: signOut + clearIndexedDbPersistence + clear queue
  HUB-->>O: Login screen
```

## The project of the public site

The Hub has a second Firebase app, `public` ([ADR-0015](../adr/0015-public-site-separate-project.md), RF-HUB-44):

- After the owner check, the Google credential of the same sign-in goes to `signInWithCredential` of the public project. No second window.
- That session has its own claim check. Its failure only affects the Site module, which then shows "Ligar ao site": one Google confirmation gives a new credential.
- "Terminar sessão" and a revoked session end both. The public Firestore cache is in memory, so nothing is left to delete.

## State — Hub session

```mermaid
stateDiagram-v2
  [*] --> SignedOut
  SignedOut --> Checking: Google sign-in
  Checking --> NoAccess: claim owner missing
  NoAccess --> SignedOut: auto sign-out
  Checking --> Active: claim owner present
  Checking --> Active: no answer from Firebase, owner verified before on this device (mobile apps)
  Active --> Locked: idle 30 min
  Locked --> Active: Google re-auth
  Active --> SignedOut: "Terminar sessão" (cache wiped)
  Locked --> SignedOut: "Terminar sessão" (cache wiped)
  Active --> SignedOut: token revoked (cache wiped)
```

## Mobile apps

| App | Lock | Notes |
|---|---|---|
| castros-finance | **Mandatory** biometric (`local_auth`, device credential fallback) on start and after 2 min in background. `FLAG_SECURE` always on | Same Google sign-in and owner claim |
| Castro's Tech | Biometric lock **optional** (off by default). `FLAG_SECURE` optional (off by default) | Settings in `tech/main.security` |
| Castro's Test | None | No identity at all |

### Opening without a connection

The ID token lasts 1 h, so an app that opens offline later than that cannot read the claim. `OwnerSession` (`castros_core`) then decides by the kind of failure:

| Result of reading the token | What the app does |
|---|---|
| Token without `owner: true`, or not signed in with Google | "Sem acesso" and sign-out |
| `user-token-expired`, `user-disabled`, `user-not-found`, `invalid-user-token`, or a rejected refresh token (`INVALID_REFRESH_TOKEN`) | "Sem acesso" and sign-out |
| Any other error: no network, captive portal, connection refused or cut, server error | Opens if this account was verified as owner before on this device; otherwise "Sem acesso" and sign-out |

A failed connection never ends a verified session, because a sign-out wipes the local cache and the changes still waiting to be sent. The Firestore rules check the claim on every server write anyway.
