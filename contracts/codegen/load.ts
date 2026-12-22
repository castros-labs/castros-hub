import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Json = null | boolean | number | string | Json[] | JsonObject;
export interface JsonObject {
  [key: string]: Json;
}

export interface SchemaFile {
  /** File name, e.g. `qr-payload.schema.json`. */
  file: string;
  json: JsonObject;
}

export const ID_BASE = 'https://castros-labs.github.io/castros-hub/contracts/';

/** Reads every `*.schema.json` in `dir`, sorted by file name so the output is deterministic. */
export function loadSchemas(dir: string): SchemaFile[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.schema.json'))
    .sort()
    .map((file) => {
      const json = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Json;
      if (typeof json !== 'object' || json === null || Array.isArray(json)) {
        throw new Error(`${file}: the root must be an object`);
      }
      if (json['$id'] !== ID_BASE + file) {
        throw new Error(`${file}: $id must be ${ID_BASE + file}`);
      }
      return { file, json };
    });
}

export interface SeedFile {
  /** File name, e.g. `finance-categories.json`. */
  file: string;
  description?: string;
  /** Schema of every item: `file.schema.json#/$defs/name`. */
  schema: string;
  /** Document ID → document. */
  items: Record<string, JsonObject>;
}

/** Reads every `*.json` in `contracts/seed`: documents that both clients create as they are. */
export function loadSeeds(dir: string): SeedFile[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => {
      const json = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Partial<SeedFile>;
      if (typeof json.schema !== 'string' || typeof json.items !== 'object') {
        throw new Error(`${file}: a seed needs "schema" and "items"`);
      }
      return { file, description: json.description, schema: json.schema, items: json.items };
    });
}
