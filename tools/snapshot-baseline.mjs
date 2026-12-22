#!/usr/bin/env node
/**
 * Snapshot the diagnostics of every corpus file into
 * packages/cobolinti/tests/corpus/baseline.json.
 *
 * Run `npm run build` first. The parser-compat test compares the live pipeline
 * with this snapshot, apart from the explicit allow-list in
 * packages/cobolinti/tests/corpus/allowlist.json.
 *
 * Usage: node tools/snapshot-baseline.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Linter } from '../packages/cobolinti/dist/index.js';

const root = dirname(fileURLToPath(import.meta.url));
const corpus = join(root, '..', 'packages', 'cobolinti', 'tests', 'corpus');
const sources = readdirSync(corpus).filter(f => /\.(cbl|cblle|sqlcblle)$/i.test(f)).sort();

const baseline = {};
for (const file of sources) {
  const result = new Linter().lintSource(readFileSync(join(corpus, file), 'utf-8'), file);
  baseline[file] = result.diagnostics
    .map(d => `${d.ruleId}|${d.range.start.line + 1}:${d.range.start.column}|${d.message}`)
    .sort();
}
writeFileSync(join(corpus, 'baseline.json'), JSON.stringify(baseline, null, 2) + '\n');
console.log(`Wrote baseline for ${sources.length} corpus files.`);
