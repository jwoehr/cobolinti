/**
 * Rule: no-string-without-on-overflow
 *
 * STRING stops moving characters when the receiving field is full, and UNSTRING
 * stops when it runs out of receiving fields. Without an ON OVERFLOW phrase the
 * program carries on with a truncated or incomplete result and nothing reports
 * it.
 *
 * This rule flags every STRING and UNSTRING statement that has no ON OVERFLOW
 * phrase. NOT ON OVERFLOW alone does not handle the failure.
 */

import { AstNode, CompilationUnit, Diagnostic, GenericStatementNode, LintRule, NodeType } from '../types.js';
import { walkUnit } from '../walker.js';

export const noStringWithoutOnOverflowRule: LintRule = {
  id: 'no-string-without-on-overflow',
  description: 'Flag STRING and UNSTRING without ON OVERFLOW; truncation goes unreported.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type !== NodeType.GenericStatement) return;
      const generic = stmt as GenericStatementNode;
      if (generic.recovered || (generic.verb !== 'STRING' && generic.verb !== 'UNSTRING')) return;
      if ((generic.handlers ?? []).some(h => h.kind === 'OVERFLOW')) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `${generic.verb} statement has no ON OVERFLOW phrase. A full receiving field truncates the result without any report.`,
        range: stmt.range,
      });
    });
    return diagnostics;
  },
};
