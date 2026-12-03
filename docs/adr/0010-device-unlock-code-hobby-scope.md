# ADR-0010 — Client device unlock codes kept on the device record (hobby scope)

- Status: Accepted
- Date: 2026-12-01
- Supersedes: [ADR-0009](0009-device-passcode-encryption.md)

## Context

ADR-0009 proposed client-side envelope encryption with a vault passphrase (no recovery) and automatic deletion 7 days after delivery. The owner reviewed it and decided it is disproportionate for a one-person **hobby**:

- The code is useful again at the **next intervention** on the same device (warranty returns, new repairs), so deleting it after each WO defeats the purpose.
- A vault passphrase that cannot be recovered adds friction and a way to lose data, for a threat (someone reading the owner's own Firestore) already covered by Google sign-in with 2-Step Verification and owner-only rules.

## Decision

1. The code is stored on the **device record** (`devices/{id}.unlockCode {type, value, updatedAt, updatedInWo}`) and offered again ("Ainda é este?") when a new WO is opened for that device.
2. **No application-level encryption** and **no automatic deletion**. Protection: owner-only rules, Google's encryption at rest, the app's optional biometric lock, encrypted backups when the backup passphrase is used.
3. UI hygiene stays: hidden until "Mostrar", no copy, never in PDFs, messages, notifications, exports, search or logs.
4. Deleted manually ("Apagar código") or by the GDPR anonymisation of the client.
5. On any warranty return, the app asks whether the code is needed to check the fault.

## Consequences

**Positive**

- No passphrase to remember; the code is there for the next repair.
- Simpler implementation and rules.

**Negative**

- Anyone who gets into the owner's Google account, an unlocked phone with the app open, or an unencrypted backup can read the codes. Accepted for the hobby scope.

## If this becomes a business

Revisit before the first paid repair: stop storing codes digitally. The code is written on paper at intake and destroyed in front of the client at delivery, and the app only records "código fornecido: sim/não". A new ADR will supersede this one.

## Alternatives considered

| Alternative | Why not |
|---|---|
| ADR-0009 envelope encryption + auto-deletion | Disproportionate for a hobby; deletion removes the code needed for the next intervention |
| Free-text note in the WO | Visible everywhere the WO text appears (PDFs, search) |
| Not storing codes | The owner explicitly wants them available |
