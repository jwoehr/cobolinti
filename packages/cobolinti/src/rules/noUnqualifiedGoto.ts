/**
 * Rule: no-unqualified-goto
 *
 * A GO TO statement with no DEPENDING ON clause (unqualified GO TO) reduces
 * readability and makes structured logic analysis harder. Computed GO TO
 * (with DEPENDING ON) is permitted.
 *
 * Note: GO TO ... DEPENDING ON is a valid, structured flow-of-control construct
 * on IBM i (equivalent to a COBOL PERFORM with EVALUATE). Only bare GO TO is flagged.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  ParagraphNode,
  SectionNode,
  GoToStatementNode,
  AstNode,
} from '../types.js';

function walkStatements(statements: AstNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.GoToStatement) {
      const goTo = stmt as GoToStatementNode;
      if (!goTo.hasDepending) {
        diagnostics.push({
          ruleId,
          severity: 'warning',
          message: `Unqualified GO TO "${goTo.targets.join(', ')}" reduces readability. Prefer PERFORM or EVALUATE.`,
          range: stmt.range,
        });
      }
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

export const noUnqualifiedGotoRule: LintRule = {
  id: 'no-unqualified-goto',
  description: 'Disallow GO TO without DEPENDING ON (unqualified GO TO).',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id);
    walkSections(unit.procedureDivision.sections, diagnostics, this.id);

    return diagnostics;
  },
};
