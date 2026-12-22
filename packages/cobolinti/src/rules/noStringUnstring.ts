/**
 * Rule: no-string-unstring
 *
 * The STRING and UNSTRING verbs perform text manipulation by joining or
 * splitting character strings using delimiter-based scanning. While valid
 * COBOL, they are notoriously difficult to read and debug:
 *
 *  - OFF-BY-ONE errors in POINTER fields are common and silent.
 *  - OVERFLOW conditions go undetected without an explicit ON OVERFLOW clause.
 *  - The same operations are more legible with INSPECT … TALLYING/REPLACING,
 *    reference modification (DATA(start:length)), or by calling a service
 *    program utility.
 *
 * This rule flags every STRING and UNSTRING statement. It is 'info' by
 * default because there are legitimate uses, especially in legacy programs
 * that pre-date reference modification.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  GenericStatementNode,
  AstNode,
} from '../types.js';
import { walkUnit } from '../walker.js';

function checkStatement(stmt: AstNode, diagnostics: Diagnostic[], ruleId: string): void {
  if (stmt.type === NodeType.GenericStatement) {
    const gs = stmt as GenericStatementNode;
    if (gs.verb === 'STRING' || gs.verb === 'UNSTRING') {
      diagnostics.push({
        ruleId,
        severity: 'info',
        message: `${gs.verb} statement detected. Consider reference modification (DATA(start:length)) or INSPECT instead — STRING/UNSTRING are error-prone and hard to review.`,
        range: stmt.range,
      });
    }
  }
}

export const noStringUnstringRule: LintRule = {
  id: 'no-string-unstring',
  description: 'Flag STRING and UNSTRING statements; reference modification or INSPECT is usually clearer.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkUnit(unit, stmt => checkStatement(stmt, diagnostics, this.id));


    return diagnostics;
  },
};
