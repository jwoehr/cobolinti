/**
 * Rule: parse-issue
 *
 * Reports the places where the parser fell back to error recovery. Each one is
 * either a syntax error in the program or a construct the parser does not
 * understand yet. In both cases the rules that depend on the surrounding
 * statements may miss problems or report false ones, so the user needs to know.
 */

import { CompilationUnit, Diagnostic, LintRule } from '../types.js';

export const parseIssueRule: LintRule = {
  id: 'parse-issue',
  description: 'Report source the parser could not understand; other rules may miss problems around it.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    return (unit.parseIssues ?? []).map(issue => ({
      ruleId: this.id,
      severity: this.defaultSeverity,
      message: `Parse issue: ${issue.message}`,
      range: issue.range,
    }));
  },
};
