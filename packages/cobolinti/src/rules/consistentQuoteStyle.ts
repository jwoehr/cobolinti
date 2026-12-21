/**
 * Rule: consistent-quote-style
 *
 * On IBM i, the PROCESS APOS compiler option changes the alphanumeric literal
 * delimiter from double-quote (") to single-quote ('), and PROCESS QUOTE
 * (the default) uses double-quote. When either option is explicitly declared
 * on the PROCESS statement, every string literal in the source should use the
 * declared delimiter; mixing delimiters creates confusion and can cause
 * compilation errors if the source is recompiled with a different option.
 *
 * The rule inspects the raw token stream stored on the CompilationUnit and
 * flags every TokenType.Literal whose delimiter does not match the declared
 * option. When neither APOS nor QUOTE appears on the PROCESS statement the
 * rule emits no diagnostics (the default is implementation-defined and
 * cannot be enforced without an explicit declaration).
 *
 * Note: numeric literals (e.g. 42, 3.14) have no surrounding quotes and are
 * never flagged.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  TokenType,
} from '../types.js';

/** Returns true when the PROCESS options declare APOS quoting. */
function isAposDeclared(processOptions: string[]): boolean {
  return processOptions.some(o => /^APOS$/i.test(o));
}

/** Returns true when the PROCESS options declare QUOTE quoting. */
function isQuoteDeclared(processOptions: string[]): boolean {
  return processOptions.some(o => /^QUOTE$/i.test(o));
}

/** Returns the outer delimiter of an alphanumeric literal token value, or null for numeric literals. */
function literalDelimiter(value: string): "'" | '"' | null {
  if (value.startsWith("'")) return "'";
  if (value.startsWith('"')) return '"';
  return null; // numeric literal
}

export const consistentQuoteStyleRule: LintRule = {
  id: 'consistent-quote-style',
  description:
    'When PROCESS APOS or PROCESS QUOTE is declared, flag string literals ' +
    'that use the wrong delimiter (single-quote for QUOTE, double-quote for APOS).',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];

    const apos = isAposDeclared(unit.processOptions);
    const quote = isQuoteDeclared(unit.processOptions);

    // Neither option declared — cannot determine expected style.
    if (!apos && !quote) return diagnostics;

    // Both declared is a compiler error in practice, but we treat the last
    // encountered as winning; here we just skip to avoid false positives.
    if (apos && quote) return diagnostics;

    const expectedDelimiter = apos ? "'" : '"';
    const wrongDelimiter = apos ? '"' : "'";
    const optionName = apos ? 'APOS' : 'QUOTE';
    const expectedName = apos ? "single-quote (')" : 'double-quote (")';

    if (!unit.tokens) return diagnostics;

    for (const token of unit.tokens) {
      if (token.type !== TokenType.Literal) continue;
      const delim = literalDelimiter(token.value);
      if (delim === null) continue; // numeric literal
      if (delim === wrongDelimiter) {
        diagnostics.push({
          ruleId: this.id,
          severity: this.defaultSeverity,
          message:
            `String literal uses ${delim === '"' ? 'double-quote (")' : "single-quote (')"} ` +
            `but PROCESS ${optionName} requires ${expectedName}. ` +
            `Change the delimiter to match the declared PROCESS option.`,
          range: token.range,
        });
      }
    }

    return diagnostics;
  },
};
