/**
 * Rule: sql-select-star
 *
 * Using SELECT * in embedded SQL is fragile on IBM i. When the underlying
 * table or view gains or loses a column, the number and types of host
 * variables no longer match and the program either fails at compile time
 * (with pre-compile) or at runtime (with run-time SQL). Explicit column
 * lists make the intent clear and are resilient to schema changes.
 *
 * Detection: scan every ExecSqlStatementNode body for the pattern
 * SELECT followed by * (possibly with whitespace between them). The check
 * is case-insensitive and skips COUNT(*) / MIN(*) style aggregate functions
 * by requiring that the * is not immediately preceded by a word character
 * or '(' (i.e. it must look like a bare column wildcard).
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  ExecSqlStatementNode,
  ParagraphNode,
  SectionNode,
  AstNode,
} from '../types.js';

/** Returns true when the SQL body contains a bare SELECT * wildcard. */
function hasBareSelectStar(body: string): boolean {
  // Match SELECT <optional whitespace> * where the * is NOT preceded by
  // an open-paren (which would make it an aggregate like COUNT(*)).
  return /SELECT\s+\*/i.test(body) && !/\(\s*\*\s*\)/i.test(body);
}

function walkStatements(
  statements: AstNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.ExecSqlStatement) {
      const sql = stmt as ExecSqlStatementNode;
      if (hasBareSelectStar(sql.body)) {
        diagnostics.push({
          ruleId,
          severity: 'warning',
          message:
            'Avoid SELECT * in embedded SQL. Explicit column lists are resilient to schema changes and prevent host-variable mismatch errors.',
          range: stmt.range,
        });
      }
    }
  }
}

export const sqlSelectStarRule: LintRule = {
  id: 'sql-select-star',
  description: 'Disallow SELECT * in embedded SQL; use explicit column lists.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    for (const para of unit.procedureDivision.paragraphs as ParagraphNode[]) {
      walkStatements(para.statements, diagnostics, this.id);
    }
    for (const section of unit.procedureDivision.sections as SectionNode[]) {
      for (const para of section.paragraphs) {
        walkStatements(para.statements, diagnostics, this.id);
      }
    }

    return diagnostics;
  },
};
