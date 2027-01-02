/** Why a change was refused. The screens turn it into text; the app has the same reasons. */
export type TechIssue =
  | 'statusChange'
  /** Another device changed it since it was shown. */
  | 'workOrderChanged'
  /** The state, the quote or its draft changed since the window opened. */
  | 'quoteChanged'
  | 'refundTooHigh'
  /** A part of the quote was already bought in another quantity. */
  | 'orderedQuantity'
  /** A kept part was already used elsewhere. */
  | 'stockUsed'
  | 'partHasClaim'
  /** The app also cleans its file in Google Drive. */
  | 'partHasInvoice'
  /** The payment, or its event for castros-finance, is not the one that was shown. */
  | 'paymentChanged'
  | 'gone'
  /** Another device changed the same fields since the form opened. */
  | 'fieldsChanged'
  | 'codeChanged'
  | 'clientGone'
  /** A part of the price book that was merged into another. */
  | 'priceGone'
  | 'deviceGone'
  | 'supplierGone'
  | 'supplierExists'
  | 'recommendsItself'
  | 'clientHasWorkOrders'
  | 'clientRecommendedOthers'
  | 'deviceHasWorkOrders'
  | 'workOrderInProgress'
  | 'hasPayments'
  | 'hasPurchases'
  | 'hasStockParts'
  /** Photos or documents: the app also cleans Google Drive and what is waiting to be sent. */
  | 'hasFiles';

export class TechError extends Error {
  readonly issue: TechIssue;
  constructor(issue: TechIssue) {
    super(issue);
    this.issue = issue;
  }
}

export function refuse(issue: TechIssue): never {
  throw new TechError(issue);
}
