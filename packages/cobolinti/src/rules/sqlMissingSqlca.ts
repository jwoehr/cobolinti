/**
 * Rule: sql-missing-sqlca
 *
 * Any program that contains EXEC SQL blocks should declare SQLCA
 * (or use INCLUDE SQLCA) to handle SQLCODE / SQLSTATE values.
 *
 * Detection: if ExecSql tokens appear in the source but neither the string
 * "SQLCA" nor "SQLCODE" appears in WORKING-STORAGE item names, emit a warning.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  ParagraphNode,
  SectionNode,
  AstNode,
} from '../types.js';

function hasSqlStatements(unit: CompilationUnit): boolean {
  if (!unit.procedureDivision) return false;

  function walkStatements(stmts: AstNode[]): boolean {
    return stmts.some(s => s.type === NodeType.ExecSqlStatement);
  }

  function walkParagraphs(paras: ParagraphNode[]): boolean {
    return paras.some(p => walkStatements(p.statements));
  }

  if (walkParagraphs(unit.procedureDivision.paragraphs)) return true;

  for (const section of unit.procedureDivision.sections) {
    if (walkParagraphs((section as SectionNode).paragraphs)) return true;
  }

  return false;
}

function hasSqlcaDeclaration(unit: CompilationUnit): boolean {
  if (!unit.dataDivision) return false;

  const allItems = [
    ...unit.dataDivision.workingStorage,
    ...unit.dataDivision.localStorage,
  ];

  return allItems.some(
    item =>
      item.name.toUpperCase() === 'SQLCA' ||
      item.name.toUpperCase() === 'SQLCODE' ||
      item.name.toUpperCase() === 'SQLSTATE',
  );
}

export const sqlMissingSqlcaRule: LintRule = {
  id: 'sql-missing-sqlca',
  description: 'Programs with EXEC SQL must declare SQLCA (or SQLCODE/SQLSTATE) in WORKING-STORAGE.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];

    if (!hasSqlStatements(unit)) return diagnostics;
    if (hasSqlcaDeclaration(unit)) return diagnostics;

    diagnostics.push({
      ruleId: this.id,
      severity: this.defaultSeverity,
      message: 'Program uses EXEC SQL but does not declare SQLCA, SQLCODE, or SQLSTATE in WORKING-STORAGE.',
      range: unit.range,
    });

    return diagnostics;
  },
};
