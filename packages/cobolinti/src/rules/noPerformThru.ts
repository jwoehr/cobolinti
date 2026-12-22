/**
 * Rule: no-perform-thru
 *
 * PERFORM para-1 THRU para-2 creates a range dependency: any paragraph
 * inserted between para-1 and para-2 in the source is silently executed,
 * making the control flow fragile and difficult to analyse.
 *
 * On IBM i (ILE COBOL) this pattern is particularly risky because source
 * members are frequently edited in-place without a full re-review of range
 * PERFORMs. Prefer explicit PERFORM of each paragraph by name.
 *
 * The PerformStatementNode.hasThru flag is set by the parser whenever
 * THRU or THROUGH appears in the PERFORM clause.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  PerformStatementNode,
  AstNode,
} from '../types.js';
import { walkUnit } from '../walker.js';

function checkStatement(stmt: AstNode, diagnostics: Diagnostic[], ruleId: string): void {
  if (stmt.type === NodeType.PerformStatement) {
    const perform = stmt as PerformStatementNode;
    if (perform.hasThru) {
      diagnostics.push({
        ruleId,
        severity: 'warning',
        message: `PERFORM … THRU creates range coupling; inserting a paragraph between the endpoints silently changes behaviour. Prefer explicit PERFORM of each paragraph by name.`,
        range: stmt.range,
      });
    }
  }
}

export const noPerformThruRule: LintRule = {
  id: 'no-perform-thru',
  description: 'Disallow PERFORM … THRU / THROUGH range coupling.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkUnit(unit, stmt => checkStatement(stmt, diagnostics, this.id));


    return diagnostics;
  },
};
