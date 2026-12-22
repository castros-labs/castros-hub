# Flow — Quote request to work order, tracking and review

> What crosses between the public and the private project ([ADR-0015](../adr/0015-public-site-separate-project.md)). Rules: [castros-tech public-site](https://github.com/castros-labs/castros-tech/blob/main/docs/04-domain/public-site.md) · [castros-site domain docs](https://github.com/castros-labs/castros-site/tree/main/docs/04-domain).

## Sequence

```mermaid
sequenceDiagram
  autonumber
  actor V as Visitor
  participant S as castrosfix.pt
  participant PUB as Firestore (public project)
  participant T as Castro's Tech / Hub
  participant PRV as Firestore (private project)

  V->>S: "Pedir orçamento" (consent ticked)
  S->>PUB: batch: create leads/{leadId} + leadLimits/{today} +1
  PUB-->>T: Listener: new request in "Hoje"
  T->>V: Reply by WhatsApp, phone or e-mail
  T->>PUB: leads/{leadId}.status = contacted
  T->>PRV: batch: create clients/{leadId} (or pick an existing client) + devices + workOrders/{leadId}
  PRV-->>T: Confirmed by the server
  T->>PUB: delete leads/{leadId}

  Note over T,PUB: Every change of state, once the WO has its final number
  T->>PRV: status, statusHistory
  T->>PUB: set publicTracking/{sha256("WO-0042|contact")}, one per contact
  V->>S: /acompanhar?wo=WO-0042 + phone or e-mail
  S->>PUB: get publicTracking/{hash}
  PUB-->>V: State, dates, device type

  Note over T,PUB: Delivery, "Pedir avaliação"
  T->>PRV: workOrders/{id}.reviewInvite {token}
  T->>PUB: create reviewInvites/{token}
  V->>S: /avaliar#35;{token}
  S->>PUB: create reviews/{token} (pending)
  T->>PUB: Hub: approved or removed (with a reason)
```

## Nothing is lost or duplicated without a shared transaction

| Step | If it stops half-way | What repairs it |
|---|---|---|
| Convert a request | The WO exists and the request was not deleted | `workOrders/{leadId}` uses the request's id. Converting again finds it, creates nothing and deletes the request |
| Update tracking | The WO changed and the public document did not | The batch that changes the state also sets `publicTrackingPending`. It is cleared only when the public write is confirmed and the state is still the same. On start, pending WOs are written again |
| Change a contact or anonymise a client | Old hashes still answer | The WO keeps the ids it wrote in `publicTrackingIds`. They are deleted, and retried until confirmed |
| Create an invite | The WO has a token the public project does not know | The token is written again, with the same id, when the link is shared |
