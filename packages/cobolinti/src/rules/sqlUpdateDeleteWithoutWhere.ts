/**
 * Rule: sql-update-delete-without-where
 *
 * An embedded SQL UPDATE or DELETE FROM with no WHERE clause changes or removes
 * every row of the table. That is rarely intended, and on IBM i it can be
 * difficult to undo when the file is not under commitment control.
 *
 * Detection: the statement text after EXEC SQL starts with UPDATE or DELETE FROM
 * and contains no WHERE keyword. WHERE CURRENT OF cursor counts as a WHERE
 * clause. A WHERE that appears only in a subquery of the SET clause is not
 * distinguished from an outer WHERE.
 */

import { AstNode, CompilationUnit, Diagnostic, ExecSqlStatementNode, LintRule, NodeType } from '../types.js';
import { walkUnit } from '../walker.js';

/** The SQL text of an EXEC SQL block, without the EXEC SQL prefix, END-EXEC and string literals. */
function sqlText(body: string): string {
  return body
    .replace(/^\s*EXEC\s+SQL\b/i, '')
    .replace(/\bEND-EXEC\b\s*\.?\s*$/i, '')
    .replace(/'(?:[^']|'')*'/g, "''")
    .trim();
}

export const sqlUpdateDeleteWithoutWhereRule: LintRule = {
  id: 'sql-update-delete-without-where',
  description: 'Flag embedded SQL UPDATE and DELETE FROM statements with no WHERE clause.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type !== NodeType.ExecSqlStatement) return;
      const sql = sqlText((stmt as ExecSqlStatementNode).body);
      const verb = /^(UPDATE|DELETE\s+FROM)\b/i.exec(sql);
      if (!verb || /\bWHERE\b/i.test(sql)) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `Embedded SQL ${verb[1].toUpperCase().replace(/\s+/g, ' ')} has no WHERE clause and affects every row of the table.`,
        range: stmt.range,
      });
    });
    return diagnostics;
  },
};
