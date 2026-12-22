#!/usr/bin/env node
/**
 * Differential harness: compare the cobolinti parser with GnuCOBOL.
 *
 * For every source file given on the command line (or every file in the corpus
 * directory when none is given) the script
 *   1. runs `cobc -fsyntax-only` and records pass or error, and
 *   2. runs the cobolinti pipeline and records the number of parse issues
 *      (statements or entries that fell back to error recovery),
 * then buckets the files:
 *   both-pass | parser-fails-cobc-passes | parser-passes-cobc-fails | both-fail
 *
 * The script reports only. It exits 0 unless --strict is given, in which case
 * it exits 1 when the bucket parser-fails-cobc-passes is not empty.
 * When `cobc` is not installed, the cobc column is reported as "skipped".
 *
 * Run `npm run build` first.
 *
 * Usage: node tools/cobc-compare.mjs [--strict] [--free] [-I copybook-dir] [files...]
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenize, preprocess, parse, SourceFormat } from '../packages/cobolinti/dist/index.js';

const root = dirname(fileURLToPath(import.meta.url));
const corpus = join(root, '..', 'packages', 'cobolinti', 'tests', 'corpus');

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const forceFree = args.includes('--free');
const includes = [];
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '-I') includes.push(args[++i]);
  else if (!args[i].startsWith('--')) files.push(args[i]);
}
if (files.length === 0) {
  for (const f of readdirSync(corpus).filter(f => /\.(cbl|cblle|sqlcblle)$/i.test(f)).sort()) {
    files.push(join(corpus, f));
  }
}

const haveCobc = spawnSync('cobc', ['--version'], { encoding: 'utf-8' }).status === 0;

function runCobc(file, source) {
  if (!haveCobc) return { status: 'skipped', detail: '' };
  const free = forceFree || /^\s*>>\s*FREE/im.test(source);
  const cobcArgs = ['-fsyntax-only', free ? '-free' : '-fixed', ...includes.flatMap(i => ['-I', i]), file];
  const r = spawnSync('cobc', cobcArgs, { encoding: 'utf-8' });
  return { status: r.status === 0 ? 'pass' : 'error', detail: (r.stderr ?? '').trim() };
}

function runParser(source) {
  const started = process.hrtime.bigint();
  const { tokens, finalFormat, processOptions } = tokenize(source, SourceFormat.Fixed);
  const pre = preprocess(tokens, processOptions, finalFormat);
  const unit = parse(pre.tokens, pre.sourceFormat, pre.processOptions);
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  const issues = unit.parseIssues ?? [];
  return { status: issues.length === 0 ? 'pass' : 'error', issues, ms };
}

const buckets = {
  'both-pass': [],
  'parser-fails-cobc-passes': [],
  'parser-passes-cobc-fails': [],
  'both-fail': [],
  'cobc-skipped': [],
};

for (const file of files) {
  const source = readFileSync(file, 'utf-8');
  const cobc = runCobc(file, source);
  const parser = runParser(source);
  const record = { file: basename(file), parserIssues: parser.issues.length, ms: parser.ms.toFixed(1) };
  if (cobc.status === 'skipped') buckets['cobc-skipped'].push({ ...record, parser: parser.status });
  else if (parser.status === 'pass' && cobc.status === 'pass') buckets['both-pass'].push(record);
  else if (parser.status === 'error' && cobc.status === 'pass') buckets['parser-fails-cobc-passes'].push(record);
  else if (parser.status === 'pass') buckets['parser-passes-cobc-fails'].push(record);
  else buckets['both-fail'].push(record);
  for (const issue of parser.issues) {
    console.log(`  ${basename(file)}:${issue.range.start.line + 1}:${issue.range.start.column} ${issue.message}`);
  }
}

console.log(JSON.stringify(buckets, null, 2));
console.log(haveCobc ? '' : 'cobc not found: cobc column skipped.');
if (strict && buckets['parser-fails-cobc-passes'].length > 0) process.exit(1);
