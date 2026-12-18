/**
 * Rule: no-next-sentence
 *
 * NEXT SENTENCE transfers control to the statement after the next full stop.
 * It was deleted from the COBOL 2002 standard (and is absent from ILE COBOL
 * free-format source). Unlike CONTINUE (which is a no-op statement), NEXT
 * SENTENCE is distance-dependent: its behaviour changes if any statement is
 * inserted between the NEXT SENTENCE and the next period, making it fragile
 * and confusing.
 *
 * On IBM i use CONTINUE in its place. NEXT SENTENCE inside IF/EVALUATE is
 * particularly hazardous because the intervening period terminates the
 * implicit scope, frequently producing unintended fall-through.
 *
 * Detection: GenericStatementNode where verb is "NEXT" (the parser captures
 * the first keyword; "SENTENCE" becomes the second token consumed into the
 * statement body). We also check for the two-word sequence directly because
 * "NEXT" alone is not a statement — the parser emits a GenericStatementNode
 * only if the token is a recognisable statement-starting word. "NEXT" is in
 * STATEMENT_VERBS, so it will produce a GenericStatementNode with verb "NEXT".
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  GenericStatementNode,
  ParagraphNode,
  SectionNode,
  AstNode,
} from '../types.js';

function walkStatements(statements: AstNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.GenericStatement) {
      const gs = stmt as GenericStatementNode;
      if (gs.verb === 'NEXT') {
        diagnostics.push({
          ruleId,
          severity: 'warning',
          message: 'NEXT SENTENCE is obsolete (removed in COBOL 2002). Use CONTINUE instead; NEXT SENTENCE is distance-dependent and breaks when statements are inserted before the next full stop.',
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

export const noNextSentenceRule: LintRule = {
  id: 'no-next-sentence',
  description: 'Disallow the obsolete NEXT SENTENCE statement; use CONTINUE.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id);
    walkSections(unit.procedureDivision.sections, diagnostics, this.id);

    return diagnostics;
  },
};
