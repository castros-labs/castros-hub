// Contracts code generator (RNF-25, ADR-0012).
//
//   node contracts/codegen/main.ts           write the generated code
//   node contracts/codegen/main.ts --check   exit 1 if the committed code differs
//
// The output directories are owned by the generator: files it does not produce are removed.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { emitZod } from './emit-zod.ts';
import { buildIr } from './ir.ts';
import { loadSchemas } from './load.ts';

const root = resolve(import.meta.dirname, '..', '..');
const check = process.argv.includes('--check');

const ir = buildIr(loadSchemas(join(root, 'contracts')));

/** Output directory (relative to the repo root) → file name → content. */
const outputs = new Map<string, Map<string, string>>([['src/contracts', emitZod(ir)]]);

const problems: string[] = [];
for (const [dir, files] of outputs) {
  const abs = join(root, dir);
  const existing = existsSync(abs) ? readdirSync(abs) : [];
  for (const name of existing) {
    if (!files.has(name)) {
      if (check) problems.push(`${dir}/${name}: not produced by the generator`);
      else rmSync(join(abs, name));
    }
  }
  for (const [name, content] of files) {
    const path = join(abs, name);
    const current = existsSync(path) ? readFileSync(path, 'utf8').replace(/\r\n/g, '\n') : undefined;
    if (current === content) continue;
    if (check) {
      problems.push(`${dir}/${name}: ${current === undefined ? 'missing' : 'differs from the schemas'}`);
    } else {
      mkdirSync(abs, { recursive: true });
      writeFileSync(path, content);
    }
  }
}

if (problems.length > 0) {
  console.error('Generated contracts code is out of date. Run `npm run contracts:gen` and commit:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(check ? 'OK: generated contracts code is up to date' : 'Generated contracts code written');
