// Identifier helpers shared by the IR builder and the emitters.

/** Splits `qr-payload`, `positiveCents` or `web_laptop` into words. */
export function words(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => w.length > 0);
}

export function pascal(s: string): string {
  return words(s)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

export function camel(s: string): string {
  const p = pascal(s);
  return p.charAt(0).toLowerCase() + p.slice(1);
}

export function snake(s: string): string {
  return words(s)
    .map((w) => w.toLowerCase())
    .join('_');
}

export function isIdentifier(s: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
}

/** `qr-payload.schema.json` → `qrPayload`. */
export function moduleName(file: string): string {
  return camel(file.replace(/\.schema\.json$/, ''));
}
