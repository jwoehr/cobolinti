/**
 * Rule: no-text-past-column-72
 *
 * In fixed-format source the compiler reads columns 8-72 and ignores everything
 * from column 73 on. A statement that runs past the margin is silently cut off,
 * so the program compiles (or fails) with a different meaning than it appears to
 * have. This is a classic problem in IBM i source members.
 *
 * Columns 73-80 are also the traditional program-identification area, so text
 * there is not wrong by itself. The rule reports overflow text only when it
 * does not look like an identifier:
 *   - a word straddles the margin (columns 72 and 73 are both non-blank), or
 *   - the overflow is more than one plain alphanumeric word of up to 8
 *     characters, for example "WS-FS." or "STOP RUN."
 *
 * Free-format source has no margin and is not checked. Comment lines are not
 * checked.
 */

import { CompilationUnit, Diagnostic, LintRule, TokenType } from '../types.js';

/** A single alphanumeric word of up to 8 characters is taken for an identification field. */
const IDENTIFICATION_FIELD = /^[A-Za-z0-9#@$_]{1,8}$/;

export const noTextPastColumn72Rule: LintRule = {
  id: 'no-text-past-column-72',
  description: 'Flag code that runs past column 72 in fixed-format source; the compiler ignores it.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    for (const token of unit.tokens ?? []) {
      if (token.type !== TokenType.OverflowText) continue;
      // The token value starts at column 72; the overflow proper starts at column 73.
      const overflow = token.value.substring(1).trim();
      const straddles = /\S/.test(token.value[0]) && /\S/.test(token.value[1] ?? ' ');
      if (!straddles && IDENTIFICATION_FIELD.test(overflow)) continue;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `Text "${overflow}" extends past column 72 and is ignored by the compiler. Move it onto a continuation line.`,
        range: {
          start: { line: token.range.start.line, column: token.range.start.column + 1 },
          end: token.range.end,
        },
      });
    }
    return diagnostics;
  },
};
