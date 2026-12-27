/** A document of a collection. `createdAt`: when the server created it, an instant. */
export type Entry<T> = { id: string; value: T; createdAt?: string | undefined };
