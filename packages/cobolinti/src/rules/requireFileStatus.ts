/**
 * Rule: require-file-status
 *
 * A SELECT entry without a FILE STATUS clause gives the program no way to find
 * out why an I/O statement failed. On IBM i the runtime then ends the program
 * with a generic file error message instead of letting it handle the failure
 * (for example a duplicate key, a record lock or a missing member).
 *
 * This rule flags every SELECT entry in FILE-CONTROL that has no FILE STATUS
 * clause.
 */

import { CompilationUnit, Diagnostic, LintRule } from '../types.js';

export const requireFileStatusRule: LintRule = {
  id: 'require-file-status',
  description: 'Flag SELECT entries without a FILE STATUS clause; the program cannot test I/O results without one.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    for (const entry of unit.environmentDivision?.fileControl ?? []) {
      if (entry.fileStatus) continue;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `File "${entry.name}" has no FILE STATUS clause. Without it the program cannot test the result of an I/O statement.`,
        range: entry.range,
      });
    }
    return diagnostics;
  },
};
