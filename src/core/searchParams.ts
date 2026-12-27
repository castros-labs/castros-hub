// Values of an address (RF-HUB-06). It can be typed by hand, and the router reads "123" as a number.

function text(value: unknown): string | undefined {
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' && value.length <= 200 ? value : undefined;
}

/** Part of a document path, so no slashes. */
export function idParam(value: unknown): string | undefined {
  const found = text(value);
  return found && !found.includes('/') ? found : undefined;
}

export function monthParam(value: unknown): string | undefined {
  const found = text(value);
  return found && /^\d{4}-(0[1-9]|1[0-2])$/.test(found) ? found : undefined;
}

export function oneOf<T extends string>(values: readonly T[], value: unknown): T | undefined {
  return values.find((known) => known === value);
}

/** A month, "2026-12", or a year, "2026". */
export function periodParam(value: unknown): string | undefined {
  const found = text(value);
  return found && /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(found) ? found : undefined;
}
