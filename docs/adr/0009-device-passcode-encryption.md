# ADR-0009 — Client device unlock codes: client-side envelope encryption

- Status: Superseded by [ADR-0010](0010-device-unlock-code-hobby-scope.md)
- Date: 2026-12-01

## Context

Repairs often need the device unlocked (testing after the repair, enrolling a test fingerprint in Castro's Test, checking calls and cameras). Clients give their PIN, password or pattern at intake. Writing it on paper or in a WO note leaves it readable by anyone with access to Firestore, the backups, a screenshot or a shoulder. The platform is Firebase Spark: no Cloud Functions or KMS to hold a server-side key, and the repos are public.

## Decision

1. The code is stored **only on the WO** (`devicePasscode`), with the client's **explicit consent** ticked at intake.
2. **Envelope encryption on the client**:
   - A random 256-bit **DEK** encrypts every code with **AES-GCM-256**, a fresh 96-bit nonce, and the **WO id as AAD**.
   - The DEK is stored in `tech/main.vault` only **wrapped** by a KEK derived from a **vault passphrase** (PBKDF2-SHA256, 600 000 iterations, 16-byte salt): the same parameters as the encrypted backups ([ADR-0008](0008-client-side-backups.md)). The passphrase is never stored.
   - On the Tech phone the DEK is also kept wrapped by an **Android Keystore** key that requires biometric or device-credential authentication, so daily reveals need only biometrics. The Hub asks for the passphrase once per browser session and keeps the DEK in memory only.
3. **Reveal on demand**: a tap on "Mostrar" + biometrics (Tech) or passphrase (Hub), visible for 30 s, screen capture blocked, no copy, audit entry without the value.
4. **Never leaves the WO**: excluded from PDFs (the receipt only says "fornecido: sim"), messages, notifications, exports, search and logs. Rules accept only the ciphertext shape and reject plaintext-looking keys.
5. **Short retention**: deleted `passcodeRetentionDays` (default 7, 0–30) after the WO is delivered or closed. The Tech app and the Hub sweep expired codes when they open; GDPR anonymisation also deletes them.

## Consequences

**Positive**

- Firestore, backups and anyone with database access see only ciphertext.
- Works offline and at 0 €.
- Stolen phone: the code still needs the owner's biometrics; a ciphertext moved to another WO does not decrypt.

**Negative**

- A forgotten vault passphrase makes stored codes unreadable. "Repor cofre" deletes them and the owner asks the clients again (explicit warning when the vault is created).
- Deletion depends on one of the apps being opened (no server). Retention can overrun by the time between openings.
- A compromised, unlocked phone with the owner's biometrics can still reveal codes: accepted for a single-user setup, mitigated by the audit trail and the short retention.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Plain text in a WO note | Readable in Firestore, backups and screenshots |
| Key only in the Android Keystore (no passphrase) | Codes become unreadable in the Hub and after a phone change or reinstall |
| Server-side encryption (Cloud KMS, Functions) | Needs the Blaze plan (ADR-0001) |
| Not storing codes at all | Forces asking the client again at every step; the owner explicitly wants it stored |
