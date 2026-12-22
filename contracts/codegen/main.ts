// Contracts code generator (RNF-25, ADR-0013).
//
//   node contracts/codegen/main.ts           write the generated code
//   node contracts/codegen/main.ts --check   exit 1 if the committed code differs
//
// The output directories are owned by the generator: files it does not produce are removed.

import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { emitDart } from './emit-dart.ts';
import { emitZod } from './emit-zod.ts';
import { buildIr } from './ir.ts';
import { loadSchemas, loadSeeds } from './load.ts';

/** Must match `environment.sdk` of packages/castros_contracts and the formatter page width there. */
const DART_LANGUAGE_VERSION = '3.14';
const DART_LINE_LENGTH = 120;

const root = resolve(import.meta.dirname, '..', '..');
const check = process.argv.includes('--check');

const ir = buildIr(loadSchemas(join(root, 'contracts')));
const seeds = loadSeeds(join(root, 'contracts', 'seed'));

/** Runs `dart format` (the `DART` env var, or `dart` on the PATH) on the generated Dart files. */
function formatDart(files: Map<string, string>): Map<string, string> {
  const dir = mkdtempSync(join(tmpdir(), 'castros-contracts-'));
  try {
    for (const [name, content] of files) writeFileSync(join(dir, name), content);
    const dart = process.env['DART'] ?? 'dart';
    const args = ['format', `--language-version=${DART_LANGUAGE_VERSION}`, `--line-length=${DART_LINE_LENGTH}`, dir];
    const stdio: ['ignore', 'ignore', 'inherit'] = ['ignore', 'ignore', 'inherit'];
    if (process.platform === 'win32') {
      // dart is a .bat on Windows, which needs a shell: pass one quoted command line.
      execSync([dart, ...args].map((a) => `"${a}"`).join(' '), { stdio });
    } else {
      execFileSync(dart, args, { stdio });
    }
    return new Map([...files.keys()].map((n) => [n, readFileSync(join(dir, n), 'utf8').replace(/\r\n/g, '\n')]));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Output directory (relative to the repo root) → file name → content. */
const outputs = new Map<string, Map<string, string>>([
  ['src/contracts', emitZod(ir)],
  ['packages/castros_contracts/lib/src/generated', formatDart(emitDart(ir, seeds))],
]);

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
