/** A document of a collection. `createdOn`: the Lisbon day on which it was created, once the server said it. */
export type Entry<T> = { id: string; value: T; createdOn?: string | undefined };
