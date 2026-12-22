/**
 * Rule: no-alter
 *
 * The ALTER statement is obsolete (deleted from COBOL 2002 standard) and
 * makes control flow analysis nearly impossible. Flag every occurrence.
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
  if (stmt.type === NodeType.AlterStatement) {
    diagnostics.push({
      ruleId,
      severity: 'warning',
      message: 'ALTER statement is obsolete and makes control flow analysis impossible.',
      range: stmt.range,
    });
  }
}

export const noAlterRule: LintRule = {
  id: 'no-alter',
  description: 'Disallow the obsolete ALTER statement.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkUnit(unit, stmt => checkStatement(stmt, diagnostics, this.id));


    return diagnostics;
  },
};
