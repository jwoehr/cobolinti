/**
 * Rule: sql-missing-whenever
 *
 * On IBM i, embedded SQL programs that execute DML or SELECT statements
 * without a WHENEVER directive rely on the programmer to check SQLCODE or
 * SQLSTATE after every statement. A missing WHENEVER SQLERROR (or WHENEVER
 * NOT FOUND) means that SQL errors can go undetected and the program
 * continues processing with invalid data.
 *
 * This rule fires when a program contains at least one EXEC SQL block
 * whose body is not a WHENEVER, INCLUDE, DECLARE, or CONNECT directive,
 * and the program has no WHENEVER SQLERROR statement anywhere.
 *
 * Detection: scan all ExecSqlStatementNode bodies.
 * - Collect whether any "real" (non-declarative) SQL exists.
 * - Check whether a WHENEVER SQLERROR clause is present anywhere.
 * If real SQL exists but no WHENEVER SQLERROR is found, emit a diagnostic.
 */

import { CompilationUnit, Diagnostic, ExecSqlStatementNode, LintRule, NodeType } from '../types.js';
import { walkUnit } from '../walker.js';

/** Bodies that are purely declarative — they don't execute and don't need WHENEVER. */
const DECLARATIVE_PATTERN =
  /^\s*(WHENEVER|INCLUDE|DECLARE|BEGIN\s+DECLARE|END\s+DECLARE|CONNECT)/i;

/** Pattern matching a WHENEVER SQLERROR directive. */
const WHENEVER_SQLERROR_PATTERN = /WHENEVER\s+SQLERROR/i;
/** Pattern matching a WHENEVER NOT FOUND directive (also useful to check). */
const WHENEVER_NOTFOUND_PATTERN = /WHENEVER\s+NOT\s+FOUND/i;

function gatherAllBodies(unit: CompilationUnit): string[] {
  const bodies: string[] = [];
  walkUnit(unit, stmt => {
    if (stmt.type === NodeType.ExecSqlStatement) bodies.push((stmt as ExecSqlStatementNode).body);
  });
  return bodies;
}

export const sqlMissingWheneverRule: LintRule = {
  id: 'sql-missing-whenever',
  description:
    'Programs with executable embedded SQL should have a WHENEVER SQLERROR directive to prevent silent SQL failures.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    const bodies = gatherAllBodies(unit);
    if (bodies.length === 0) return diagnostics;

    const hasRealSql = bodies.some(b => !DECLARATIVE_PATTERN.test(b));
    if (!hasRealSql) return diagnostics;

    const hasWheneverSqlerror = bodies.some(b => WHENEVER_SQLERROR_PATTERN.test(b));
    const hasWheneverNotFound = bodies.some(b => WHENEVER_NOTFOUND_PATTERN.test(b));

    if (!hasWheneverSqlerror) {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message:
          'Program contains executable EXEC SQL but no WHENEVER SQLERROR directive. Add "EXEC SQL WHENEVER SQLERROR GOTO error-para END-EXEC" to prevent silent SQL failures.',
        range: unit.range,
      });
    }

    if (!hasWheneverNotFound) {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message:
          'Program contains executable EXEC SQL but no WHENEVER NOT FOUND directive. Add "EXEC SQL WHENEVER NOT FOUND GOTO not-found-para END-EXEC" to handle missing rows explicitly.',
        range: unit.range,
      });
    }

    return diagnostics;
  },
};
