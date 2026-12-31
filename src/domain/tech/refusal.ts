/** Why a change of a work order was refused. The screens turn it into text; the app has the same reasons. */
export type TechIssue =
  | 'statusChange'
  /** Another device changed it since it was shown. */
  | 'workOrderChanged'
  | 'refundTooHigh'
  /** A part of the quote was already bought in another quantity. */
  | 'orderedQuantity'
  /** A kept part was already used elsewhere. */
  | 'stockUsed'
  | 'partHasClaim'
  /** The payment, or its event for castros-finance, is not the one that was shown. */
  | 'paymentChanged'
  | 'gone';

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
