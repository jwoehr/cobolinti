/**
 * Rule: no-alter
 *
 * The ALTER statement is obsolete (deleted from COBOL 2002 standard) and
 * makes control flow analysis nearly impossible. Flag every occurrence.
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

function walkStatements(statements: AstNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.AlterStatement) {
      diagnostics.push({
        ruleId,
        severity: 'warning',
        message: 'ALTER statement is obsolete and makes control flow analysis impossible.',
        range: stmt.range,
      });
    }
  }
}

function walkParagraphs(paragraphs: ParagraphNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const para of paragraphs) {
    walkStatements(para.statements, diagnostics, ruleId);
  }
}

function walkSections(sections: SectionNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const section of sections) {
    walkParagraphs(section.paragraphs, diagnostics, ruleId);
  }
}

export const noAlterRule: LintRule = {
  id: 'no-alter',
  description: 'Disallow the obsolete ALTER statement.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id);
    walkSections(unit.procedureDivision.sections, diagnostics, this.id);

    return diagnostics;
  },
};
