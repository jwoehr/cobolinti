/**
 * Rule: require-stop-run
 *
 * The main program should end with STOP RUN (or GOBACK for called programs).
 * Missing STOP RUN can cause programs to fall through or loop on IBM i.
 *
 * This rule checks whether any paragraph in the procedure division contains
 * a STOP RUN or GOBACK statement.  Checking only the textually last paragraph
 * produces false positives when a utility/subroutine paragraph appears after
 * the main paragraph that already ends with STOP RUN.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  ProcedureDivisionNode,
} from '../types.js';

function hasTerminator(proc: ProcedureDivisionNode): boolean {
  // Collect all paragraphs: top-level first, then inside sections.
  const allParagraphs = [
    ...proc.paragraphs,
    ...proc.sections.flatMap(s => s.paragraphs),
  ];

  for (const para of allParagraphs) {
    for (const stmt of para.statements) {
      if (
        stmt.type === NodeType.StopRunStatement ||
        stmt.type === NodeType.GobackStatement
      ) {
        return true;
      }
    }
  }
  return false;
}

export const requireStopRunRule: LintRule = {
  id: 'require-stop-run',
  description: 'The procedure division should contain at least one STOP RUN or GOBACK.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    const proc = unit.procedureDivision;

    // Count total statements so we can skip truly empty procedure divisions.
    const totalStatements = [
      ...proc.paragraphs,
      ...proc.sections.flatMap(s => s.paragraphs),
    ].reduce((n, p) => n + p.statements.length, 0);

    if (totalStatements === 0) return diagnostics;

    if (!hasTerminator(proc)) {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: 'Procedure division does not end with STOP RUN or GOBACK.',
        range: proc.range,
      });
    }

    return diagnostics;
  },
};
