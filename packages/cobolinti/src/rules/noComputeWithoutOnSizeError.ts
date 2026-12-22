/**
 * Rule: no-compute-without-on-size-error
 *
 * The COMPUTE statement performs arithmetic and assigns the result to one or
 * more receiving fields. If the result is too large for the receiving field,
 * the value is silently truncated — no exception is raised and no SQLCODE-
 * style indicator is set. The ON SIZE ERROR phrase is the only mechanism for
 * detecting overflow in a COMPUTE statement.
 *
 * On IBM i, silent numeric truncation causes incorrect financial calculations,
 * count overflows, and corrupted index values, all without any visible
 * diagnostic. Adding ON SIZE ERROR (and a corresponding NOT ON SIZE ERROR
 * branch) makes overflow handling explicit.
 *
 * This rule flags every COMPUTE statement that does not contain ON SIZE ERROR
 * or the abbreviated SIZE ERROR form. The severity is 'warning' because
 * overflow in COMPUTE is a genuinely dangerous silent failure.
 */

import { AstNode, CompilationUnit, Diagnostic, LintRule, NodeType, StatementBase } from '../types.js';
import { walkUnit } from '../walker.js';

function checkStatement(stmt: AstNode, diagnostics: Diagnostic[], ruleId: string): void {
  if (stmt.type !== NodeType.GenericStatement || (stmt as { verb?: string }).verb !== 'COMPUTE') return;
  const handlers = (stmt as StatementBase).handlers ?? [];
  if (handlers.some(h => h.kind === 'SIZE ERROR')) return;
  diagnostics.push({
    ruleId,
    severity: 'warning',
    message:
      'COMPUTE statement has no ON SIZE ERROR clause. Numeric overflow is silently truncated without it. Add ON SIZE ERROR to handle overflow explicitly.',
    range: stmt.range,
  });
}

export const noComputeWithoutOnSizeErrorRule: LintRule = {
  id: 'no-compute-without-on-size-error',
  description: 'Flag COMPUTE statements that lack ON SIZE ERROR; silent numeric overflow is a common IBM i bug.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    walkUnit(unit, stmt => checkStatement(stmt, diagnostics, this.id));
    return diagnostics;
  },
};
