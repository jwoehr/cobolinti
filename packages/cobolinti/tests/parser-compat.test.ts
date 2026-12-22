/**
 * Parser compatibility test.
 *
 * Lints every file in tests/corpus and asserts that the diagnostics match the
 * snapshot recorded from the heuristic parser (corpus/baseline.json), apart
 * from the explicit allow-list of intended changes (corpus/allowlist.json).
 *
 * allowlist.json shape:
 *   { "<file>": { "reason": "...", "remove": ["<entry>"], "add": ["<entry>"] } }
 * where an entry is "ruleId|line:column|message" (1-based line, 0-based column).
 *
 * Regenerate the baseline with `node tools/snapshot-baseline.mjs` only when the
 * old pipeline is the reference; otherwise record changes in the allow-list.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Linter } from '../src/linter.js';

const here = dirname(fileURLToPath(import.meta.url));
const corpusDir = join(here, 'corpus');

interface AllowEntry { reason: string; remove?: string[]; add?: string[] }

const baseline: Record<string, string[]> =
  JSON.parse(readFileSync(join(corpusDir, 'baseline.json'), 'utf-8'));
const allowlist: Record<string, AllowEntry> =
  JSON.parse(readFileSync(join(corpusDir, 'allowlist.json'), 'utf-8'));

const files = readdirSync(corpusDir).filter(f => /\.(cbl|cblle|sqlcblle)$/i.test(f)).sort();

function expectedFor(file: string): string[] {
  const allow = allowlist[file];
  const removed = new Set(allow?.remove ?? []);
  const expected = (baseline[file] ?? []).filter(e => !removed.has(e));
  expected.push(...(allow?.add ?? []));
  return expected.sort();
}

describe('parser-compat: corpus diagnostics match the baseline', () => {
  test('every corpus file has a baseline', () => {
    for (const file of files) expect(baseline[file]).toBeDefined();
  });

  test.each(files)('%s', file => {
    const source = readFileSync(join(corpusDir, file), 'utf-8');
    const actual = new Linter().lintSource(source, file).diagnostics
      .map(d => `${d.ruleId}|${d.range.start.line + 1}:${d.range.start.column}|${d.message}`)
      .sort();
    expect(actual).toEqual(expectedFor(file));
  });

  test('allow-list entries are justified', () => {
    for (const [file, entry] of Object.entries(allowlist)) {
      expect(files).toContain(file);
      expect(entry.reason.length).toBeGreaterThan(0);
    }
  });
});
