/**
 * Rule: no-examine
 *
 * The EXAMINE verb is an obsolete COBOL-61 holdover. It was withdrawn from
 * the COBOL standard in COBOL 85 and replaced by INSPECT. IBM i COBOL still
 * accepts EXAMINE for compatibility, but its use indicates very old code and
 * it should not appear in modern programs.
 *
 * Every EXAMINE occurrence is flagged regardless of its clause (EXAMINE ...
 * TALLYING, EXAMINE ... REPLACING ALL, etc.).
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
    if (stmt.type === NodeType.ExamineStatement) {
      diagnostics.push({
        ruleId,
        severity: 'warning',
        message: 'EXAMINE is an obsolete COBOL-61 verb. Replace with INSPECT.',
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

export const noExamineRule: LintRule = {
  id: 'no-examine',
  description: 'Disallow the obsolete EXAMINE verb; use INSPECT instead.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id);
    walkSections(unit.procedureDivision.sections, diagnostics, this.id);

    return diagnostics;
  },
};
