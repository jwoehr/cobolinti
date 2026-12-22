/**
 * Rule: no-call-without-on-exception
 *
 * A CALL to a program that cannot be found or activated fails at run time. Without
 * an ON EXCEPTION (or ON OVERFLOW) phrase the program ends with a runtime error
 * instead of handling the failure. The phrase also catches a program that is
 * missing from the library list or not authorized, which are common problems
 * when a program is moved between IBM i environments.
 *
 * This rule flags every CALL statement that has neither ON EXCEPTION nor ON
 * OVERFLOW.
 */

import { AstNode, CompilationUnit, Diagnostic, LintRule, NodeType, StatementBase } from '../types.js';
import { walkUnit } from '../walker.js';

function isHandled(stmt: StatementBase): boolean {
  return (stmt.handlers ?? []).some(h => h.kind === 'EXCEPTION' || h.kind === 'OVERFLOW');
}

export const noCallWithoutOnExceptionRule: LintRule = {
  id: 'no-call-without-on-exception',
  description: 'Flag CALL statements without ON EXCEPTION or ON OVERFLOW; a missing program ends the job step with a runtime error.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type !== NodeType.CallStatement || isHandled(stmt as StatementBase)) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: 'CALL statement has no ON EXCEPTION clause. A program that cannot be found or activated ends this program with a runtime error.',
        range: stmt.range,
      });
    });
    return diagnostics;
  },
};
