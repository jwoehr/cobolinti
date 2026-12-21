/**
 * Linter orchestrator.
 *
 * Usage:
 *   const linter = new Linter(config);
 *   const result = linter.lintSource(source, 'MYPGM.CBLLE');
 *   const result = linter.lintSource(source, 'MYPGM.SQLCBLLE');
 */

import { readFile } from 'node:fs/promises';
import {
  LinterConfig,
  LintResult,
  Diagnostic,
  Severity,
  SourceFormat,
  CompilationUnit,
} from './types.js';
import { tokenize } from './lexer.js';
import { preprocess } from './preprocessor.js';
import { parse } from './parser.js';
import { ALL_RULES, RULE_MAP } from './rules/index.js';
import type { LintRule } from './types.js';

export class Linter {
  private readonly config: LinterConfig;

  constructor(config: LinterConfig = {}) {
    this.config = config;
  }

  // -------------------------------------------------------------------------
  // Core lint pipeline
  // -------------------------------------------------------------------------

  /**
   * Lint a source string and return diagnostics.
   *
   * @param source  Raw COBOL source text.
   * @param filePath  Identifier used to populate Diagnostic.file.
   */
  lintSource(source: string, filePath = '<unknown>'): LintResult {
    const format = this.config.defaultFormat ?? SourceFormat.Fixed;

    // 1. Lex
    const { tokens, finalFormat, processOptions } = tokenize(source, format);

    // 2. Preprocess
    const preprocessed = preprocess(tokens, processOptions, finalFormat);

    // 3. Parse
    const unit: CompilationUnit = parse(preprocessed.tokens, preprocessed.sourceFormat, preprocessed.processOptions);

    // 4. Run rules
    const diagnostics = this.runRules(unit, filePath);

    return { file: filePath, diagnostics };
  }

  /**
   * Lint a file on disk and return diagnostics.
   */
  async lintFile(filePath: string): Promise<LintResult> {
    const source = await readFile(filePath, 'utf-8');
    return this.lintSource(source, filePath);
  }

  // -------------------------------------------------------------------------
  // Rule execution
  // -------------------------------------------------------------------------

  private runRules(unit: CompilationUnit, filePath: string): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    const rulesToRun = this.selectRules();

    for (const rule of rulesToRun) {
      const severityOverride = this.getSeverityOverride(rule.id);
      if (severityOverride === 'off') continue;

      const ruleOptions = this.config.rules?.[rule.id]?.options;
      const ruleDiagnostics = rule.check(unit, ruleOptions);

      for (const d of ruleDiagnostics) {
        diagnostics.push({
          ...d,
          severity: severityOverride ?? d.severity,
          file: filePath,
        });
      }
    }

    return diagnostics;
  }

  private selectRules(): LintRule[] {
    // If no rules config, run all built-in rules
    if (!this.config.rules) return ALL_RULES;

    // Merge: start with all built-in rules, honour any configured rules
    return ALL_RULES.filter(rule => {
      const cfg = this.config.rules?.[rule.id];
      return !cfg || cfg.severity !== 'off';
    });
  }

  private getSeverityOverride(ruleId: string): Severity | 'off' | undefined {
    const cfg = this.config.rules?.[ruleId];
    return cfg?.severity;
  }

  // -------------------------------------------------------------------------
  // Introspection
  // -------------------------------------------------------------------------

  /** Return metadata for all built-in rules. */
  static listRules(): Array<{ id: string; description: string; defaultSeverity: Severity }> {
    return ALL_RULES.map(r => ({
      id: r.id,
      description: r.description,
      defaultSeverity: r.defaultSeverity,
    }));
  }

  /** Look up a rule by id. */
  static getRule(id: string): LintRule | undefined {
    return RULE_MAP.get(id);
  }
}
