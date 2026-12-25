/**
 * Rule: require-scope-terminators
 *
 * A statement that is not closed by its own END-verb terminator is closed by
 * whatever comes next: an ELSE, a WHEN or, most often, a full stop. A full stop
 * closes every open scope at once, so a period placed one statement too early
 * silently moves the code that follows out of an IF, an EVALUATE or a
 * conditional phrase such as AT END.
 *
 * This rule flags IF and EVALUATE statements without END-IF / END-EVALUATE, and
 * any statement with a conditional phrase (AT END, ON SIZE ERROR, INVALID KEY,
 * ON EXCEPTION, ON OVERFLOW, SEARCH ... WHEN) without its END-verb. A READ or ADD
 * without conditional phrases has no scope to close and is not flagged. An
 * inline PERFORM without END-PERFORM is already a parse issue.
 */

import {
  AstNode,
  CompilationUnit,
  Diagnostic,
  GenericStatementNode,
  LintRule,
  NodeType,
  StatementBase,
} from '../types.js';
import { walkUnit } from '../walker.js';

/** The verb whose END-verb terminator the statement needs, or null when it needs none. */
function terminatorVerb(stmt: AstNode): string | null {
  const base = stmt as StatementBase;
  if (base.recovered) return null;
  switch (stmt.type) {
    case NodeType.IfStatement: return 'IF';
    case NodeType.EvaluateStatement: return 'EVALUATE';
    case NodeType.CallStatement:
      return (base.handlers ?? []).length > 0 ? 'CALL' : null;
    case NodeType.GenericStatement:
      return (base.handlers ?? []).length > 0 ? (stmt as GenericStatementNode).verb : null;
    default: return null;
  }
}

export const requireScopeTerminatorsRule: LintRule = {
  id: 'require-scope-terminators',
  description: 'Flag IF, EVALUATE and statements with conditional phrases that end without END-IF, END-READ or another explicit scope terminator.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    walkUnit(unit, (stmt: AstNode) => {
      const verb = terminatorVerb(stmt);
      if (verb === null || (stmt as StatementBase).hasTerminator) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `${verb} statement is not closed by END-${verb}. A period or the next ELSE or WHEN ends it, and a misplaced period silently changes which statements belong to it.`,
        range: stmt.range,
      });
    });
    return diagnostics;
  },
};
