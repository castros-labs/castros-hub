# Changelog

## 0.25.0

- Claims to the suppliers in castro's tech: `TechClaim`, a collection of its own. Clients before this version read everything else as before.
- `TechAlerts.claimStalledDays`. Clients before this version cannot read the settings once it was changed.
- `DriveFileRef` can be a video (`video/mp4`).

## 0.24.0

- Invoices of the suppliers in castro's tech: `TechInvoice`, a collection of its own. Clients before this version read everything else as before.

## 0.23.0

- Photos and PDFs of a repair: `TechPhoto`, `TechDocument`.
- What the PDFs say about the owner: `TechDocumentSettings` in `TechSettings.documents`. Clients before this version cannot read the settings once it was filled in.
- `WoDocument`: the issuer has `phone` and `website` instead of `contact`, and a device needs a brand or a model, not both.

## 0.22.0

- Days of the alerts of castro's tech: `TechAlerts` in `TechSettings.alerts`. Clients before this version cannot read the settings once a day was changed.

## 0.21.0

- Consumables and tools of castro's tech: `TechOverheadExpense`.
- `TechWorkOrder.warrantyCost`: the part of the costs that belongs to returns in warranty. Clients before this version cannot read a work order that has it.

## 0.20.0

- Stock of castro's tech: `TechStockItem`, `TechStockMovement`.
- Destination of the parts of a cancelled work order: new states and stock fields in `TechPart`, `TechWorkOrder.returnShipments`, `TechClosure.undecidedParts`, and `TechQuoteLineInput.stockItemId`. Clients before this version cannot read a work order or a part that has them.

## 0.19.0

- Orders of parts in castro's tech: supplier, dates, tracking, real cost, warranty and bridge event in `TechPart`, and `TechWorkOrder.openOrders`. Clients before this version cannot read a work order or a part that has them.
- `TechSupplier`.

## 0.18.0

- The category of the repairs is created as "castro's tech", in lowercase. Existing ones keep their name.

## 0.17.0

- Payments of castro's tech: `TechPayment` and `TechWorkOrder.payments`. Clients before this version cannot read a work order that has one.
- `TechSettings.fundingSources` and `paymentMethodFunding`.

## 0.16.0

- Quotes of castro's tech: `TechQuote` (what the client sees), `TechQuoteInternal`, `TechQuoteInput` (also the draft), `TechPreviousQuote` and `TechPart`. Clients before this version cannot read a work order that has a quote.
- Price book: `TechPriceBookEntry`, `TechPriceObservation`, `TechMargin`.
- `TechSettings.pricing`.
- `TechWorkOrder.laborCents` may be negative, and `shippingClientCents`.

## 0.15.0

- Work orders of castro's tech: `TechWorkOrder` with its history, warranty, closure and payment state, and `TechCounter`.
- `TechUnlockCode.updatedInWo`. Clients before this version cannot read a device that has it.

## 0.14.0

- castro's tech setup: `TechSettings`, `TechClient` with its `TechReferral`, `TechDevice` with its `TechUnlockCode`.
- `normalizePhone`: a phone number as people write it → E.164.

## 0.13.0

- `FinanceTransaction.version` (`FinanceTransactionVersion`): two devices that change the same transaction no longer count twice. Clients before this version cannot read a transaction that has it.

## 0.12.0

- `DriveFolders`: ids of the folders the apps created in the owner's Google Drive.

## 0.11.0

- `FinanceSettings.lastDeletionAt`: tells the clients to read the reference collections again after a physical delete.

## 0.10.0

- Monthly summaries by day: `incomeByDay`, `expenseByDay` and `activityByDay` of `FinanceMonthSummary`.
- `DashboardLayout`: order and hidden cards of a "Hoje" screen.

## 0.9.0

- Recurring transactions of castros-finance: `FinanceRecurring` and `FinanceRecurringTemplate`.

## 0.8.0

- Third parties of castros-finance: the document `FinanceThirdParty`, and `fixed` for a part typed in euros.

## 0.7.0

- Payments of credit card statements: `statementPayments` in a transaction and `openingStatementId` in the card terms.

## 0.6.0

- Entities and categorisation rules of castros-finance (`finance-ledger`), with the 13 starter rules.
- `normalizeText`: text without accents or case, to compare names and keywords.

## 0.5.0

- Message from the contact page of the public site (ADR-0016): `site-message`.

## 0.4.0

- Public site documents (ADR-0015): `site-content`, `lead`, `review` (with `reviewInvite`), `public-tracking`; `phoneE164`, `email` and `documentId` definitions.

## 0.3.0

- Finance ledger documents (`finance-ledger.schema.json`): transactions, monthly summaries, credit card statements.

## 0.2.0

- Finance setup documents (`finance-setup.schema.json`) and the 23 initial categories.

## 0.1.0

- Models generated from `bridge-event`, `common`, `qr-payload`, `test-catalog` and `wo-document` schemas.
- `Money`, `Micros` (half-even), `LisbonDate`, `YearMonth`.
- CT1 codec with `Ct1Collector`, index check and note sanitising; CTP1 `PairingToken`.
