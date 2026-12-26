/**
 * Rule: sql-undefined-host-variable
 *
 * A host variable (:NAME) in embedded SQL must be declared in the Data
 * Division. An undeclared name makes the SQL precompiler fail, and a typo in a
 * host variable is easy to make and hard to spot in a long statement.
 *
 * Detection: every :NAME in the text of an EXEC SQL statement of the procedure
 * division (string literals are ignored) is looked up among the data items of
 * all sections. For a qualified host variable (:GROUP.FIELD) every part is
 * looked up. The fields of SQLCA are always known.
 *
 * COPY members are not expanded, and an EXEC SQL INCLUDE of anything other than
 * SQLCA or SQLDA may declare more items. The rule stays silent for a program
 * that uses either.
 */

import {
  AstNode,
  CompilationUnit,
  DataDivisionNode,
  Diagnostic,
  ExecSqlStatementNode,
  LintRule,
  NodeType,
  TokenType,
} from '../types.js';
import { walkUnit } from '../walker.js';

/** Fields of SQLCA and SQLDA that exist without a declaration of their own. */
const SQLCA_NAMES = new Set([
  'SQLCA', 'SQLCAID', 'SQLCABC', 'SQLCODE', 'SQLERRM', 'SQLERRML', 'SQLERRMC',
  'SQLERRP', 'SQLERRD', 'SQLWARN', 'SQLWARN0', 'SQLWARN1', 'SQLWARN2', 'SQLWARN3',
  'SQLWARN4', 'SQLWARN5', 'SQLWARN6', 'SQLWARN7', 'SQLWARN8', 'SQLWARN9', 'SQLWARNA',
  'SQLSTATE', 'SQLEXT', 'SQLDA',
]);

function declaredNames(data: DataDivisionNode | undefined): Set<string> {
  const names = new Set<string>(SQLCA_NAMES);
  if (!data) return names;
  for (const section of [data.workingStorage, data.localStorage, data.fileSection, data.linkage]) {
    for (const item of section) names.add(item.name.toUpperCase());
  }
  return names;
}

/** The host variable names in an EXEC SQL block, in order of appearance, without duplicates. */
function hostVariables(body: string): string[] {
  const text = body.replace(/'(?:[^']|'')*'/g, "''").replace(/"[^"]*"/g, '""');
  const found = new Set<string>();
  for (const m of text.matchAll(/:\s*([A-Za-z0-9][A-Za-z0-9-]*(?:\.[A-Za-z0-9][A-Za-z0-9-]*)*)/g)) {
    for (const part of m[1].split('.')) found.add(part.toUpperCase());
  }
  return [...found];
}

export const sqlUndefinedHostVariableRule: LintRule = {
  id: 'sql-undefined-host-variable',
  description: 'Flag host variables in embedded SQL that are not declared in the Data Division.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;
    if ((unit.tokens ?? []).some(t => t.type === TokenType.CopyStatement)) return diagnostics;
    if ((unit.dataDivision?.sqlIncludes ?? []).some(n => n !== 'SQLCA' && n !== 'SQLDA')) return diagnostics;

    const declared = declaredNames(unit.dataDivision);
    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type !== NodeType.ExecSqlStatement) return;
      for (const name of hostVariables((stmt as ExecSqlStatementNode).body)) {
        if (declared.has(name)) continue;
        diagnostics.push({
          ruleId: this.id,
          severity: this.defaultSeverity,
          message: `Host variable ":${name}" is not declared in the Data Division.`,
          range: stmt.range,
        });
      }
    });
    return diagnostics;
  },
};
