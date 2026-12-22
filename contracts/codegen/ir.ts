// Intermediate representation of the contracts, shared by the Zod and Dart emitters.
//
// Only a closed subset of JSON Schema 2020-12 is supported. Every keyword the builder
// does not consume is an error, so a schema can never be generated half-way silently.

import type { Json, JsonObject, SchemaFile } from './load.ts';
import { isIdentifier, moduleName, pascal } from './names.ts';

export type Prim = string | number | boolean;

export type Node =
  | { kind: 'string'; minLength?: number; maxLength?: number; pattern?: string; format?: 'date-time' }
  | { kind: 'integer'; minimum?: number; maximum?: number }
  | { kind: 'number'; minimum?: number; maximum?: number }
  | { kind: 'boolean' }
  | { kind: 'const'; value: Prim }
  | { kind: 'nullable'; inner: Node }
  | { kind: 'union'; options: Node[] }
  | { kind: 'array'; items: Node; minItems?: number; maxItems?: number; uniqueItems: boolean }
  | { kind: 'map'; values: Node; maxProperties?: number }
  | { kind: 'ref'; name: string };

export interface Field {
  /** Key in JSON. */
  key: string;
  /** Name in generated code (`x-name`, defaults to the key). */
  name: string;
  required: boolean;
  description?: string;
  node: Node;
}

/** `if: {properties: {whenKey: {const: whenValue}}} then: {required, properties: {k: {const|pattern}}}`. */
export interface Condition {
  whenKey: string;
  whenValue: Prim;
  /** When false, an absent `whenKey` also satisfies the `if` (JSON Schema semantics). */
  whenRequired: boolean;
  requires: string[];
  constraints: Constraint[];
}

export interface Constraint {
  key: string;
  const?: Prim;
  pattern?: string;
}

interface NamedBase {
  name: string;
  /** Module (schema file) that defines the type, e.g. `qrPayload`. */
  module: string;
  description?: string;
}

export type Named =
  | (NamedBase & { kind: 'alias'; defKey: string; node: Node })
  | (NamedBase & { kind: 'enum'; values: Prim[]; valueNames: string[] })
  | (NamedBase & { kind: 'object'; fields: Field[]; conditions: Condition[] })
  | (NamedBase & { kind: 'tuple'; items: Field[]; minItems: number });

export interface Module {
  name: string;
  file: string;
  /** Named types defined in this module, in discovery order. */
  types: string[];
}

export interface Ir {
  modules: Module[];
  named: Map<string, Named>;
  /** `file.schema.json#defKey` → type name. */
  defNames: Map<string, string>;
}

const ANNOTATIONS = new Set([
  '$schema',
  '$id',
  '$comment',
  'title',
  'description',
  'x-name',
  'x-type-name',
  'x-enum-names',
]);

class SchemaError extends Error {
  constructor(path: string, message: string) {
    super(`${path}: ${message}`);
  }
}

function asObject(s: Json | undefined, path: string): JsonObject {
  if (typeof s !== 'object' || s === null || Array.isArray(s)) {
    throw new SchemaError(path, 'expected a schema object');
  }
  return s;
}

function isPrim(v: Json | undefined): v is Prim {
  return typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

function description(s: JsonObject): string | undefined {
  const d = s['description'];
  return typeof d === 'string' ? d : undefined;
}

/** Reads keywords of one schema object and remembers which ones were consumed. */
class Reader {
  private readonly used = new Set<string>();
  readonly s: JsonObject;
  readonly path: string;

  constructor(s: Json | undefined, path: string) {
    this.s = asObject(s, path);
    this.path = path;
  }

  has(k: string): boolean {
    return k in this.s;
  }

  get(k: string): Json | undefined {
    this.used.add(k);
    return this.s[k];
  }

  num(k: string, integer = false): number | undefined {
    const v = this.get(k);
    if (v === undefined) return undefined;
    if (typeof v !== 'number' || (integer && !Number.isInteger(v))) {
      throw new SchemaError(this.path, `"${k}" must be ${integer ? 'an integer' : 'a number'}`);
    }
    return v;
  }

  str(k: string): string | undefined {
    const v = this.get(k);
    if (v === undefined) return undefined;
    if (typeof v !== 'string') throw new SchemaError(this.path, `"${k}" must be a string`);
    return v;
  }

  arr(k: string): Json[] | undefined {
    const v = this.get(k);
    if (v === undefined) return undefined;
    if (!Array.isArray(v)) throw new SchemaError(this.path, `"${k}" must be an array`);
    return v;
  }

  strings(k: string): string[] | undefined {
    const v = this.arr(k);
    if (v === undefined) return undefined;
    if (!v.every((x) => typeof x === 'string')) {
      throw new SchemaError(this.path, `"${k}" must be an array of strings`);
    }
    return v;
  }

  obj(k: string): JsonObject | undefined {
    const v = this.get(k);
    return v === undefined ? undefined : asObject(v, `${this.path}/${k}`);
  }

  /** Fails on any keyword that was not consumed and is not an annotation. */
  done(): void {
    for (const k of Object.keys(this.s)) {
      if (!this.used.has(k) && !ANNOTATIONS.has(k)) {
        throw new SchemaError(this.path, `unsupported keyword "${k}"`);
      }
    }
  }
}

class Builder {
  private readonly named = new Map<string, Named>();
  private readonly modules: Module[] = [];
  /** `file#defKey` → type name. */
  private readonly defNames = new Map<string, string>();
  private readonly files: SchemaFile[];

  constructor(files: SchemaFile[]) {
    this.files = files;
    for (const f of files) {
      const defs = f.json['$defs'];
      if (defs === undefined) continue;
      for (const [key, def] of Object.entries(asObject(defs, `${f.file}#/$defs`))) {
        const typeName = asObject(def, `${f.file}#/$defs/${key}`)['x-type-name'];
        this.defNames.set(`${f.file}#${key}`, typeof typeName === 'string' ? typeName : pascal(key));
      }
    }
  }

  build(): Ir {
    for (const f of this.files) {
      const module: Module = { name: moduleName(f.file), file: f.file, types: [] };
      this.modules.push(module);
      const defs = f.json['$defs'];
      if (defs !== undefined) {
        for (const [key, def] of Object.entries(asObject(defs, f.file))) {
          this.def(f.file, module.name, key, def);
        }
      }
      const { $defs: _defs, ...root } = f.json;
      if (root['type'] === undefined) {
        // Definitions-only module (common.schema.json).
        new Reader(root, f.file).done();
      } else {
        this.node(root, f.file, f.file, pascal(module.name), module.name);
      }
    }
    for (const n of this.named.values()) {
      this.modules.find((m) => m.name === n.module)?.types.push(n.name);
    }
    return { modules: this.modules, named: this.named, defNames: this.defNames };
  }

  private def(file: string, module: string, key: string, def: Json): void {
    const name = this.defNames.get(`${file}#${key}`) ?? pascal(key);
    const path = `${file}#/$defs/${key}`;
    const n = this.node(def, path, file, name, module);
    if (n.kind === 'ref' && n.name === name) return; // enum, object or tuple named after the def
    this.register(
      { kind: 'alias', name, module, description: description(asObject(def, path)), defKey: key, node: n },
      path,
    );
  }

  private register(n: Named, path: string): Node {
    const existing = this.named.get(n.name);
    if (existing !== undefined) {
      const strip = (x: Named): string => JSON.stringify({ ...x, description: undefined });
      if (strip(existing) !== strip(n)) {
        throw new SchemaError(path, `type name ${n.name} is already used by a different shape`);
      }
    } else {
      this.named.set(n.name, n);
    }
    return { kind: 'ref', name: n.name };
  }

  private resolveRef(ref: string, file: string, path: string): string {
    const m = /^([a-z0-9-]+\.schema\.json)?#\/\$defs\/([A-Za-z0-9_]+)$/.exec(ref);
    if (m === null) throw new SchemaError(path, `unsupported $ref "${ref}"`);
    const name = this.defNames.get(`${m[1] ?? file}#${m[2]}`);
    if (name === undefined) throw new SchemaError(path, `unresolved $ref "${ref}"`);
    return name;
  }

  /**
   * Builds the IR node of a schema. `ctxName` is the type name used when the schema
   * defines an enum, an object or a tuple inline (unless it has `x-type-name`).
   */
  private node(s: Json, path: string, file: string, ctxName: string, module: string): Node {
    const r = new Reader(s, path);
    const xType = r.s['x-type-name'];
    const name = typeof xType === 'string' ? xType : ctxName;
    if (!isIdentifier(name)) throw new SchemaError(path, `invalid type name "${name}"`);

    if (r.has('$ref')) {
      const ref = r.str('$ref') ?? '';
      r.done();
      return { kind: 'ref', name: this.resolveRef(ref, file, path) };
    }
    if (r.has('anyOf')) {
      const options = (r.arr('anyOf') ?? []).map((o, i) =>
        this.node(o, `${path}/anyOf/${i}`, file, `${name}Option${i}`, module),
      );
      r.done();
      return { kind: 'union', options };
    }
    if (r.has('enum')) return this.enumeration(r, name, module);
    if (r.has('const')) {
      const value = r.get('const');
      if (!isPrim(value)) throw new SchemaError(path, 'const must be a string, number or boolean');
      r.done();
      return { kind: 'const', value };
    }

    const t = r.get('type');
    const types = typeof t === 'string' ? [t] : Array.isArray(t) ? t : [];
    if (types.length === 0 || !types.every((x) => typeof x === 'string')) {
      throw new SchemaError(path, '"type" must be a string or an array of strings');
    }
    const nullable = types.includes('null');
    const rest = types.filter((x): x is string => typeof x === 'string' && x !== 'null');
    let n: Node;
    if (rest.length === 1) {
      n = this.typed(rest[0] ?? '', r, file, name, module);
    } else if (rest.length > 1) {
      n = { kind: 'union', options: rest.map((x) => this.primitive(x, path)) };
    } else {
      throw new SchemaError(path, '"type" cannot be only null');
    }
    r.done();
    return nullable ? { kind: 'nullable', inner: n } : n;
  }

  private primitive(t: string, path: string): Node {
    switch (t) {
      case 'string':
      case 'integer':
      case 'number':
      case 'boolean':
        return { kind: t };
      default:
        throw new SchemaError(path, `type "${t}" cannot be part of a union`);
    }
  }

  private typed(t: string, r: Reader, file: string, name: string, module: string): Node {
    switch (t) {
      case 'string': {
        const format = r.str('format');
        if (format !== undefined && format !== 'date-time') {
          throw new SchemaError(r.path, `unsupported format "${format}"`);
        }
        return {
          kind: 'string',
          minLength: r.num('minLength', true),
          maxLength: r.num('maxLength', true),
          pattern: r.str('pattern'),
          format,
        };
      }
      case 'integer':
        return { kind: 'integer', minimum: r.num('minimum', true), maximum: r.num('maximum', true) };
      case 'number':
        return { kind: 'number', minimum: r.num('minimum'), maximum: r.num('maximum') };
      case 'boolean':
        return { kind: 'boolean' };
      case 'object':
        if (r.has('properties')) return this.object(r, file, name, module);
        return {
          kind: 'map',
          values: this.node(r.get('additionalProperties') ?? null, `${r.path}/additionalProperties`, file, `${name}Value`, module),
          maxProperties: r.num('maxProperties', true),
        };
      case 'array':
        if (r.has('prefixItems')) return this.tuple(r, file, name, module);
        return {
          kind: 'array',
          items: this.node(r.get('items') ?? null, `${r.path}/items`, file, `${name}Item`, module),
          minItems: r.num('minItems', true),
          maxItems: r.num('maxItems', true),
          uniqueItems: r.get('uniqueItems') === true,
        };
      default:
        throw new SchemaError(r.path, `unsupported type "${t}"`);
    }
  }

  private enumeration(r: Reader, name: string, module: string): Node {
    const values = r.arr('enum') ?? [];
    const t = r.get('type');
    const strings = values.every((v) => typeof v === 'string');
    const ints = values.every((v) => typeof v === 'number' && Number.isInteger(v));
    if (values.length === 0 || (!strings && !ints)) {
      throw new SchemaError(r.path, 'enum values must be all strings or all integers');
    }
    if (t !== undefined && t !== (strings ? 'string' : 'integer')) {
      throw new SchemaError(r.path, '"type" does not match the enum values');
    }
    const xNames = r.s['x-enum-names'];
    let valueNames: string[];
    if (Array.isArray(xNames)) {
      if (xNames.length !== values.length || !xNames.every((x) => typeof x === 'string')) {
        throw new SchemaError(r.path, 'x-enum-names must have one string per enum value');
      }
      valueNames = xNames;
    } else if (strings) {
      valueNames = values;
    } else {
      throw new SchemaError(r.path, 'integer enums need x-enum-names');
    }
    if (!valueNames.every(isIdentifier) || new Set(valueNames).size !== valueNames.length) {
      throw new SchemaError(r.path, 'enum value names must be unique identifiers (use x-enum-names)');
    }
    r.done();
    return this.register(
      { kind: 'enum', name, module, description: description(r.s), values: values as Prim[], valueNames },
      r.path,
    );
  }

  private fieldName(s: Json | undefined, key: string, path: string): string {
    const x = asObject(s, path)['x-name'];
    const name = typeof x === 'string' ? x : key;
    if (!isIdentifier(name)) throw new SchemaError(path, `"${name}" is not a valid field name (use x-name)`);
    return name;
  }

  private object(r: Reader, file: string, name: string, module: string): Node {
    if (r.get('additionalProperties') !== false) {
      throw new SchemaError(r.path, 'objects with properties must set "additionalProperties": false');
    }
    const props = r.obj('properties') ?? {};
    const required = r.strings('required') ?? [];
    for (const k of required) {
      if (!(k in props)) throw new SchemaError(r.path, `required "${k}" is not a property`);
    }
    const fields: Field[] = Object.entries(props).map(([key, ps]) => {
      const path = `${r.path}/properties/${key}`;
      const fname = this.fieldName(ps, key, path);
      return {
        key,
        name: fname,
        required: required.includes(key),
        description: description(asObject(ps, path)),
        node: this.node(ps, path, file, name + pascal(fname), module),
      };
    });
    const conditions: Condition[] = [];
    if (r.has('if')) conditions.push(this.condition(r.get('if'), r.get('then'), fields, r.path));
    for (const [i, entry] of (r.arr('allOf') ?? []).entries()) {
      const e = new Reader(entry, `${r.path}/allOf/${i}`);
      conditions.push(this.condition(e.get('if'), e.get('then'), fields, e.path));
      e.done();
    }
    return this.register({ kind: 'object', name, module, description: description(r.s), fields, conditions }, r.path);
  }

  private condition(ifS: Json | undefined, thenS: Json | undefined, fields: Field[], path: string): Condition {
    const ir = new Reader(ifS, `${path}/if`);
    const ip = ir.obj('properties') ?? {};
    const keys = Object.keys(ip);
    const whenKey = keys[0];
    if (keys.length !== 1 || whenKey === undefined) {
      throw new SchemaError(ir.path, '"if" must test exactly one property');
    }
    const pr = new Reader(ip[whenKey], `${ir.path}/properties/${whenKey}`);
    const whenValue = pr.get('const');
    if (!isPrim(whenValue)) throw new SchemaError(pr.path, '"if" supports only a primitive const');
    pr.done();
    const ifRequired = ir.strings('required') ?? [];
    if (ifRequired.some((k) => k !== whenKey)) throw new SchemaError(ir.path, '"if" may only require the tested property');
    ir.done();
    const field = fields.find((f) => f.key === whenKey);
    if (field === undefined) throw new SchemaError(ir.path, `"${whenKey}" is not a property`);

    if (thenS === undefined) throw new SchemaError(path, '"if" needs "then"');
    const tr = new Reader(thenS, `${path}/then`);
    const requires = tr.strings('required') ?? [];
    const constraints: Constraint[] = Object.entries(tr.obj('properties') ?? {}).map(([key, cs]) => {
      const cr = new Reader(cs, `${tr.path}/properties/${key}`);
      const c: Constraint = { key };
      if (cr.has('const')) {
        const v = cr.get('const');
        if (!isPrim(v)) throw new SchemaError(cr.path, 'const must be primitive');
        c.const = v;
      } else if (cr.has('pattern')) {
        c.pattern = cr.str('pattern');
      } else {
        throw new SchemaError(cr.path, '"then" properties support only const or pattern');
      }
      cr.done();
      return c;
    });
    tr.done();
    for (const k of [...requires, ...constraints.map((c) => c.key)]) {
      if (!fields.some((f) => f.key === k)) throw new SchemaError(tr.path, `"${k}" is not a property`);
    }
    return {
      whenKey,
      whenValue,
      whenRequired: field.required || ifRequired.includes(whenKey),
      // Properties that are always required need no extra check.
      requires: requires.filter((k) => !fields.some((f) => f.key === k && f.required)),
      constraints,
    };
  }

  private tuple(r: Reader, file: string, name: string, module: string): Node {
    if (r.get('items') !== false) throw new SchemaError(r.path, 'tuples must set "items": false');
    const prefix = r.arr('prefixItems') ?? [];
    const items: Field[] = prefix.map((ps, i) => {
      const path = `${r.path}/prefixItems/${i}`;
      const fname = this.fieldName(ps, `item${i}`, path);
      return {
        key: String(i),
        name: fname,
        required: true,
        description: description(asObject(ps, path)),
        node: this.node(ps, path, file, name + pascal(fname), module),
      };
    });
    const minItems = r.num('minItems', true) ?? items.length;
    const maxItems = r.num('maxItems', true) ?? items.length;
    if (maxItems !== items.length || minItems < 1 || minItems > items.length) {
      throw new SchemaError(r.path, 'tuple minItems/maxItems must fit prefixItems');
    }
    items.forEach((it, i) => {
      it.required = i < minItems;
    });
    return this.register({ kind: 'tuple', name, module, description: description(r.s), items, minItems }, r.path);
  }
}

export function buildIr(files: SchemaFile[]): Ir {
  return new Builder(files).build();
}

/** Named types referenced directly by a named type. */
export function deps(n: Named): string[] {
  const out: string[] = [];
  const walk = (x: Node): void => {
    switch (x.kind) {
      case 'ref':
        out.push(x.name);
        break;
      case 'nullable':
        walk(x.inner);
        break;
      case 'union':
        x.options.forEach(walk);
        break;
      case 'array':
        walk(x.items);
        break;
      case 'map':
        walk(x.values);
        break;
      default:
        break;
    }
  };
  if (n.kind === 'alias') walk(n.node);
  if (n.kind === 'object') n.fields.forEach((f) => walk(f.node));
  if (n.kind === 'tuple') n.items.forEach((f) => walk(f.node));
  return out;
}

/** Named types of a module, dependencies first. */
export function sortedTypes(ir: Ir, module: Module): Named[] {
  const out: Named[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (name: string): void => {
    const n = ir.named.get(name);
    if (n === undefined || n.module !== module.name || state.get(name) === 'done') return;
    if (state.get(name) === 'visiting') throw new Error(`${module.file}: recursive type ${name} is not supported`);
    state.set(name, 'visiting');
    deps(n).forEach(visit);
    state.set(name, 'done');
    out.push(n);
  };
  module.types.forEach(visit);
  return out;
}
