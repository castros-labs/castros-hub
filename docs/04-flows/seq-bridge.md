# Flow — Bridge Tech → Finance

> Keeps personal account balances correct when hobby money moves through personal accounts, **without** mixing the hobby's P&L into personal reports. Contract: [`bridge-event.schema.json`](../../contracts/bridge-event.schema.json) · Decision: [ADR-0003](../adr/0003-single-project-logical-isolation.md).

## Sequence — WO payment, confirmation and later reversal

```mermaid
sequenceDiagram
  autonumber
  actor O as Owner
  participant TA as castro's tech
  participant FS as Firestore
  participant FA as castros-finance (or Hub Finance)

  O->>TA: Register payment WO-0042: 70,00 € · MB Way → fundingKey "mbPersonal"
  TA->>FS: batch (works offline):<br/>• workOrders/{wo}.payments.{n} {amountCents: 7000, …}<br/>• workOrders/{wo}.payment (summary)<br/>• bridge/main/events/wo-{wo}-pay-{n} {direction: in, status: pending}
  Note over TA,FS: Deterministic ID: re-sending the same write cannot create duplicates

  FS-->>FA: Snapshot listener on events where status == pending
  FA-->>O: "1 movimento do castro's tech por confirmar"
  O->>FA: Open pending item
  FA->>FA: accountId = finance/main.fundingKeyMap["mbPersonal"]
  alt Mapping missing
    FA-->>O: Ask for the account and offer to save the mapping
  end
  O->>FA: Confirm (1 tap)
  FA->>FS: transaction (needs a connection): read the event again
  alt Changed or answered since the owner saw it
    FS-->>FA: nothing is written
    FA-->>O: Show what it says now
  else Still the same
    FA->>FS: • transactions/bridge-{eventId} {type: income, categoryId: castrosTech (neutral), bridgeEventId}<br/>• accounts/{acc}.balanceCents += 7000<br/>• summaries/2026-11.neutralCents += 7000<br/>• events/{id} {status: confirmed, financeTransactionId, confirmedAt}
  end

  Note over O,TA: Days later the payment is corrected (it was 65,00 €)
  O->>TA: Edit payment → 65,00 €
  TA->>FS: read events/wo-{wo}-pay-{n} → status confirmed
  TA->>FS: transaction (needs a connection):<br/>• events/wo-{wo}-pay-{n}-rev-1 {kind: reversal, direction: out, 7000, reversesEventId}<br/>• events/wo-{wo}-pay-{n+1} {direction: in, 6500, pending}<br/>• payments.{n} updated + audit entry
  FA-->>O: 2 pending items (reversal + new payment) → confirm both
```

## State — bridge event

```mermaid
stateDiagram-v2
  [*] --> pending: Tech creates (deterministic id)
  pending --> pending: Tech rewrites while pending (idempotent)
  pending --> confirmed: Finance confirms (creates neutral transaction)
  pending --> dismissed: Finance ignores (e.g. already registered manually)
  confirmed --> [*]
  dismissed --> [*]
  note right of confirmed
    Frozen by rules: status, amountCents,
    direction, fundingKey, kind, occurredOn.
    Corrections = new reversal event.
  end note
```

## Producer rules (castro's tech)

| Tech action | Event ID | `kind` | `direction` |
|---|---|---|---|
| WO payment or deposit received | `wo-{woId}-pay-{n}` | `woPayment` | `in` |
| WO refund to the client | `wo-{woId}-pay-{n}` | `woPayment` | `out` |
| Part bought with personal money | `part-{partId}` | `partPurchase` | `out` |
| Return shipping when a cancelled WO's parts go back to the supplier | `wo-{woId}-ret-{n}` | `partReturnShipping` | `out` |
| Supplier refund for those parts | `wo-{woId}-rfd-{n}` | `partRefund` | `in` |
| RMA: return shipping paid | `part-{partId}-ret` | `partReturnShipping` | `out` |
| RMA: part refunded, once received | `part-{partId}-rfd` | `partRefund` | `in` |
| RMA: return shipping refunded, once received | `part-{partId}-retrfd` | `partReturnShippingRefund` | `in` |
| Stock lot bought | `stk-{movementId}` | `stockPurchase` | `out` |
| Tools or consumables | `ovh-{expenseId}` | `overheadPurchase` | `out` |
| Change or cancellation after confirmation | `{originalId}-rev-{k}` | `reversal` | inverse of the original |

`description` is generic (`"WO-0042 · pagamento"`). It never contains client names.

- The `n` of a payment is unique (milliseconds and three random digits), so two phones without a connection never choose the same one. After a correction of a confirmed event, the payment goes on in `n + 1`: the same correction made twice stays one.
- **Annulled** while `pending`: the same event becomes `dismissed`. After that: only the reversal.
- A **part** makes one event when it is bought, with its shipping (the shipping of a purchase with several parts goes in the first one). After a reversal it goes on in `part-{partId}n2`, `n3`… Correcting only the supplier, the tracking or the warranty writes no event. Reference results: [`tech-part-orders.json`](../../contracts/test-vectors/tech-part-orders.json).
- A **return to a supplier** has its own number, made like the one of a payment. Its shipping makes an event at once. Its refund makes one only when it is marked as received, with the real amount: what is only expected never reaches Finance. Reference results: [`tech-cancelled-parts.json`](../../contracts/test-vectors/tech-cancelled-parts.json).
- A **claim to a supplier** makes an event for its shipping at once, and one for each refund only when it is marked as received. After a reversal they go on in `part-{partId}n2-ret`, `n3`… (and `-rfd`, `-retrfd`). A replacement moves no money. Reference results: [`tech-warranty.json`](../../contracts/test-vectors/tech-warranty.json).
- A **stock lot** makes one event with the total paid. Taking parts from the stock, or keeping them there, moves no money and writes none.
- A **consumable or tool** makes one event with the total paid, described only as "Consumíveis · compra" or "Ferramentas · compra". After a reversal it goes on in `ovh-{expenseId}n2`, `n3`… Already paid, or gone (broken, sold, lost): no event. Reference results: [`tech-overhead.json`](../../contracts/test-vectors/tech-overhead.json).
- A change that does not move money (deposit ↔ payment) writes no event.
- **From the Hub**, the payments and the returns of a cancelled WO write the same events, always in a server transaction that reads the WO and the events first. If a movement is no longer what the owner saw, nothing is written.
- An event confirmed while the phone had no connection: the rules refuse the rewritten event and everything written with it. The app tells the owner, who corrects it again.
- A work order that gets its final number updates the number shown by its `pending` events.

## Consumer rules (castros-finance)

- `in` → `income` transaction; `out` → `expense` transaction. Both use the neutral system category **"castro's tech"**, so they affect balances and net worth but not "Rendimentos vs. Gastos" or the savings rate (RF-HUB-22).
- If the money moved through a **credit card** (e.g. `fundingKey: cardB`), the transaction follows the normal card rules: statement, `accountingMonth` and day-16 cycle.
- Reference results: [`finance-bridge.json`](../../contracts/test-vectors/finance-bridge.json).
- **Only with a connection.** Confirming and ignoring are server transactions that read the event first. If its kind, direction, amount, date, funding key or original is not what the owner saw, nothing is written and the new values appear. Without a connection the buttons are off.
- **Counted once.** The transaction has a fixed ID, `bridge-{eventId}`. Two devices, a double tap or a lost answer give the same transaction, and a confirmed event returns the one it has.
- **Account**: `fundingKeyMap[fundingKey]`. If it is missing, archived or deleted, the owner chooses and may keep the choice. Finance shows the key of a source created in castro's tech, because it never reads `tech/*`.
- **Reversal**: goes to the account where the original transaction is now, whatever the map says. If the original was ignored, the item says so.
- **Date before the opening of the account**: refused, because the opening balance already includes that money. The owner ignores the event or chooses another account.
- **Afterwards**, only the account can change in Finance ("Mudar conta"), and castro's tech does not need to know. Amount and date are corrected in castro's tech.
- "Ignorar" (`dismissed`) is for movements already registered by hand. It never deletes anything.
