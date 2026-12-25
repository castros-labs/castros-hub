// Firestore values ↔ JSON, with tags for what JSON does not have. The three SDKs that use it (web, web lite and Admin)
// have their own classes, so they are told apart by their shape.

export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };
export type JsonMap = { readonly [key: string]: Json };

/** Makes the values of one SDK. */
export type Factory = {
  timestamp: (seconds: number, nanoseconds: number) => unknown;
  reference: (path: string) => unknown;
  bytes: (base64: string) => unknown;
};

const TAGS = { __ts: 'timestamp', __ref: 'reference', __bytes: 'bytes' } as const;
const INSTANT = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/;

/** Something that a backup would not bring back as it was. Refused, instead of losing it in silence. */
export class UnsupportedValue extends Error {}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function isPlain(value: Record<string, unknown>): boolean {
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** With every digit there is: the servers keep microseconds. */
export function instantText(seconds: number, nanoseconds: number): string {
  const whole = new Date(seconds * 1000).toISOString().slice(0, 19);
  const rest = String(nanoseconds).padStart(9, '0').replace(/0+$/, '');
  return `${whole}${rest && `.${rest}`}Z`;
}

export function encode(value: unknown): Json {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new UnsupportedValue('number');
    return value;
  }
  if (Array.isArray(value)) return value.map(encode);
  if (!isObject(value)) throw new UnsupportedValue(typeof value);
  if (isPlain(value)) return encodeMap(value);
  if (typeof value.seconds === 'number' && typeof value.nanoseconds === 'number') {
    return { __ts: instantText(value.seconds, value.nanoseconds) };
  }
  if (typeof value.path === 'string' && 'firestore' in value) return { __ref: value.path };
  if (typeof value.toBase64 === 'function') return { __bytes: (value as { toBase64: () => string }).toBase64() };
  throw new UnsupportedValue('object');
}

export function encodeMap(value: Record<string, unknown>): JsonMap {
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (Object.hasOwn(TAGS, key)) throw new UnsupportedValue('key');
      return [key, encode(item)];
    }),
  );
}

function decodeTag(tag: keyof typeof TAGS, content: Json, make: Factory): unknown {
  if (typeof content !== 'string') throw new UnsupportedValue(tag);
  if (tag === '__ts') {
    const [, whole, rest = ''] = INSTANT.exec(content) ?? [];
    const milliseconds = Date.parse(`${whole}Z`);
    if (Number.isNaN(milliseconds)) throw new UnsupportedValue(tag);
    return make.timestamp(milliseconds / 1000, Number(rest.padEnd(9, '0')));
  }
  if (tag === '__ref') {
    if (!isDocumentPath(content)) throw new UnsupportedValue(tag);
    return make.reference(content);
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(content)) throw new UnsupportedValue(tag);
  return make.bytes(content);
}

export function decode(value: Json, make: Factory): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item: Json) => decode(item, make));
  const map = value as JsonMap;
  const tag = Object.keys(map).find((key): key is keyof typeof TAGS => Object.hasOwn(TAGS, key));
  if (tag) {
    if (Object.keys(map).length !== 1) throw new UnsupportedValue(tag);
    return decodeTag(tag, map[tag] ?? null, make);
  }
  return decodeMap(map, make);
}

export function decodeMap(value: JsonMap, make: Factory): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item, make)]));
}

export function isDocumentPath(path: string): boolean {
  const segments = path.split('/');
  return segments.length % 2 === 0 && segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}
