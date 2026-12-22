/**
 * Rule: no-abbreviated-conditions
 *
 * COBOL allows "abbreviated relational conditions" in IF and EVALUATE WHEN
 * clauses. For example:
 *
 *   IF WS-CODE = 1 OR 2 OR 3
 *
 * This looks like it means "if WS-CODE is 1, 2, or 3", and it does — but the
 * mechanism is non-obvious: each OR/AND that is not followed by a subject
 * inherits the subject and operator from the previous condition. The ambiguity
 * arises when mixing operators:
 *
 *   IF WS-X > 0 AND < 10    -- means WS-X > 0 AND WS-X < 10  (correct)
 *   IF WS-A = 1 OR WS-B     -- means WS-A = 1 OR WS-A = WS-B (surprising!)
 *
 * On IBM i, abbreviated conditions compile silently and produce incorrect
 * results when the programmer intended a full boolean expression. The safe
 * fix is to write out the full subject and operator in every branch.
 *
 * Detection: the parser marks a relation as abbreviated when its subject or
 * operator is inherited from an earlier relation (for example "OR 2"). The rule
 * fires on any IF whose condition tree contains such a relation.
 */

import {
  AstNode,
  CompilationUnit,
  ConditionNode,
  Diagnostic,
  IfStatementNode,
  LintRule,
  NodeType,
} from '../types.js';
import { walkUnit } from '../walker.js';

/** True when the condition tree contains a relation with an inherited subject or operator. */
function hasAbbreviation(cond: ConditionNode | null): boolean {
  if (!cond) return false;
  switch (cond.kind) {
    case 'relation':
      return cond.abbreviated;
    case 'compound':
      return hasAbbreviation(cond.left) || hasAbbreviation(cond.right);
    case 'not':
      return hasAbbreviation(cond.operand);
    default:
      return false;
  }
}

function checkStatement(stmt: AstNode, diagnostics: Diagnostic[], ruleId: string): void {
  if (stmt.type !== NodeType.IfStatement) return;
  const cond = (stmt as IfStatementNode).condition;
  if (cond && hasAbbreviation(cond)) {
    diagnostics.push({
      ruleId,
      severity: 'warning',
      message: `IF statement appears to use an abbreviated relational condition: "${cond.text}". Abbreviated conditions (e.g. "IF X = 1 OR 2") inherit the subject and operator from the previous branch, which is frequently misread. Write the full condition in each branch instead.`,
      range: { start: stmt.range.start, end: cond.range.end },
    });
  }
}

export const noAbbreviatedConditionsRule: LintRule = {
  id: 'no-abbreviated-conditions',
  description: 'Flag abbreviated relational conditions in IF statements (e.g. IF X = 1 OR 2); write the full condition in each branch.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    walkUnit(unit, stmt => checkStatement(stmt, diagnostics, this.id));
    return diagnostics;
  },
};
