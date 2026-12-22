/**
 * Rule: no-examine
 *
 * The EXAMINE verb is an obsolete COBOL-61 holdover. It was withdrawn from
 * the COBOL standard in COBOL 85 and replaced by INSPECT. IBM i COBOL still
 * accepts EXAMINE for compatibility, but its use indicates very old code and
 * it should not appear in modern programs.
 *
 * Every EXAMINE occurrence is flagged regardless of its clause (EXAMINE ...
 * TALLYING, EXAMINE ... REPLACING ALL, etc.).
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  AstNode,
} from '../types.js';
import { walkUnit } from '../walker.js';

function checkStatement(stmt: AstNode, diagnostics: Diagnostic[], ruleId: string): void {
  if (stmt.type === NodeType.ExamineStatement) {
    diagnostics.push({
      ruleId,
      severity: 'warning',
      message: 'EXAMINE is an obsolete COBOL-61 verb. Replace with INSPECT.',
      range: stmt.range,
    });
  }
}

export const noExamineRule: LintRule = {
  id: 'no-examine',
  description: 'Disallow the obsolete EXAMINE verb; use INSPECT instead.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkUnit(unit, stmt => checkStatement(stmt, diagnostics, this.id));


    return diagnostics;
  },
};
