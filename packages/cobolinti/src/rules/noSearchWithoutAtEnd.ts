/**
 * Rule: no-search-without-at-end
 *
 * When SEARCH or SEARCH ALL finds no matching table entry and the statement has
 * no AT END phrase, control passes to the next sentence as if nothing had
 * happened. The program then goes on with an index that points past the table or
 * with data from the previous search.
 *
 * This rule flags every SEARCH and SEARCH ALL statement that has no AT END
 * phrase.
 */

import { AstNode, CompilationUnit, Diagnostic, GenericStatementNode, LintRule, NodeType } from '../types.js';
import { walkUnit } from '../walker.js';

export const noSearchWithoutAtEndRule: LintRule = {
  id: 'no-search-without-at-end',
  description: 'Flag SEARCH and SEARCH ALL without AT END; a failed search falls through silently.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type !== NodeType.GenericStatement) return;
      const generic = stmt as GenericStatementNode;
      if (generic.recovered || generic.verb !== 'SEARCH') return;
      if ((generic.handlers ?? []).some(h => h.kind === 'AT END')) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: 'SEARCH statement has no AT END phrase. When no entry matches, control falls through to the next sentence without any report.',
        range: stmt.range,
      });
    });
    return diagnostics;
  },
};
