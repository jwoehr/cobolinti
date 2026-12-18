/**
 * Rule: no-perform-thru
 *
 * PERFORM para-1 THRU para-2 creates a range dependency: any paragraph
 * inserted between para-1 and para-2 in the source is silently executed,
 * making the control flow fragile and difficult to analyse.
 *
 * On IBM i (ILE COBOL) this pattern is particularly risky because source
 * members are frequently edited in-place without a full re-review of range
 * PERFORMs. Prefer explicit PERFORM of each paragraph by name.
 *
 * The PerformStatementNode.hasThru flag is set by the parser whenever
 * THRU or THROUGH appears in the PERFORM clause.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  PerformStatementNode,
  ParagraphNode,
  SectionNode,
  AstNode,
} from '../types.js';

function walkStatements(statements: AstNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.PerformStatement) {
      const perform = stmt as PerformStatementNode;
      if (perform.hasThru) {
        diagnostics.push({
          ruleId,
          severity: 'warning',
          message: `PERFORM … THRU creates range coupling; inserting a paragraph between the endpoints silently changes behaviour. Prefer explicit PERFORM of each paragraph by name.`,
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

export const noPerformThruRule: LintRule = {
  id: 'no-perform-thru',
  description: 'Disallow PERFORM … THRU / THROUGH range coupling.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id);
    walkSections(unit.procedureDivision.sections, diagnostics, this.id);

    return diagnostics;
  },
};
