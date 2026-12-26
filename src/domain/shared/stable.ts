/** The same text for the same value, whatever the order of the keys. */
export function stable(value: unknown): string | undefined {
  return JSON.stringify(value, (_, item: unknown): unknown =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}
