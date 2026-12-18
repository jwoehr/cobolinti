#!/usr/bin/env node
/**
 * cobolinti CLI entry point.
 *
 * Usage:
 *   cobolinti [options] <file> [file...]
 *
 * Options:
 *   --format <text|json>   Output format (default: text)
 *   --rules                List all available rules
 *   --free                 Treat source as free-format COBOL
 *   --fixed                Treat source as fixed-format COBOL (default)
 *   --config <path>        Path to JSON config file
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Linter } from './linter.js';
import { LinterConfig, LintResult, SourceFormat } from './types.js';

// ---------------------------------------------------------------------------
// Argument parsing (no external deps)
// ---------------------------------------------------------------------------

interface CliArgs {
  files: string[];
  format: 'text' | 'json';
  listRules: boolean;
  sourceFormat: SourceFormat;
  configPath?: string;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    files: [],
    format: 'text',
    listRules: false,
    sourceFormat: SourceFormat.Fixed,
  };

  let i = 2; // skip 'node' and script path
  while (i < argv.length) {
    const arg = argv[i];
    switch (arg) {
      case '--format':
        i++;
        if (argv[i] === 'json' || argv[i] === 'text') {
          args.format = argv[i] as 'text' | 'json';
        }
        break;
      case '--rules':
        args.listRules = true;
        break;
      case '--free':
        args.sourceFormat = SourceFormat.Free;
        break;
      case '--fixed':
        args.sourceFormat = SourceFormat.Fixed;
        break;
      case '--config':
        i++;
        args.configPath = argv[i];
        break;
      default:
        if (!arg.startsWith('--')) {
          args.files.push(arg);
        }
        break;
    }
    i++;
  }

  return args;
}

// ---------------------------------------------------------------------------
// Config loading
// ---------------------------------------------------------------------------

async function loadConfig(configPath?: string): Promise<LinterConfig> {
  if (!configPath) return {};
  try {
    const raw = await readFile(resolve(configPath), 'utf-8');
    return JSON.parse(raw) as LinterConfig;
  } catch {
    process.stderr.write(`cobolinti: cannot read config file "${configPath}"\n`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Output formatters
// ---------------------------------------------------------------------------

function formatText(results: LintResult[]): string {
  const lines: string[] = [];
  let totalErrors = 0;
  let totalWarnings = 0;

  for (const result of results) {
    if (result.diagnostics.length === 0) continue;

    lines.push(`\n${result.file}`);
    for (const d of result.diagnostics) {
      const loc = `${d.range.start.line + 1}:${d.range.start.column + 1}`;
      const sev = d.severity.padEnd(7);
      lines.push(`  ${loc.padEnd(12)} ${sev} ${d.message}  [${d.ruleId}]`);
      if (d.severity === 'error') totalErrors++;
      else if (d.severity === 'warning') totalWarnings++;
    }
  }

  if (lines.length === 0) {
    lines.push('No diagnostics found.');
  } else {
    lines.push(`\n${totalErrors} error(s), ${totalWarnings} warning(s)`);
  }

  return lines.join('\n');
}

function formatJson(results: LintResult[]): string {
  return JSON.stringify(results, null, 2);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const args = parseArgs(process.argv);

  if (args.listRules) {
    const rules = Linter.listRules();
    if (args.format === 'json') {
      process.stdout.write(JSON.stringify(rules, null, 2) + '\n');
    } else {
      for (const r of rules) {
        process.stdout.write(`${r.id.padEnd(35)} [${r.defaultSeverity}]  ${r.description}\n`);
      }
    }
    return;
  }

  if (args.files.length === 0) {
    process.stderr.write(
      'Usage: cobolinti [--format text|json] [--rules] [--free|--fixed] [--config <path>] <file...>\n',
    );
    process.exit(1);
  }

  const config: LinterConfig = await loadConfig(args.configPath);
  config.defaultFormat = args.sourceFormat;

  const linter = new Linter(config);
  const results: LintResult[] = [];

  for (const file of args.files) {
    try {
      const result = await linter.lintFile(resolve(file));
      results.push(result);
    } catch (err) {
      process.stderr.write(`cobolinti: cannot read file "${file}": ${(err as Error).message}\n`);
    }
  }

  const output = args.format === 'json' ? formatJson(results) : formatText(results);
  process.stdout.write(output + '\n');

  // Exit with code 1 if any errors
  const hasErrors = results.some(r => r.diagnostics.some(d => d.severity === 'error'));
  process.exit(hasErrors ? 1 : 0);
}

main().catch(err => {
  process.stderr.write(`cobolinti: unexpected error: ${(err as Error).message}\n`);
  process.exit(2);
});
