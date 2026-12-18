/**
 * Rule: no-move-corresponding
 *
 * MOVE CORRESPONDING (and ADD CORRESPONDING / SUBTRACT CORRESPONDING) copies
 * or operates on fields with matching names between two group items. This is
 * fragile: adding, removing, or renaming a subordinate field silently changes
 * which fields are affected. Impact analysis tooling (including this linter)
 * cannot determine the affected fields without full type information.
 *
 * On IBM i the pattern also complicates migration to free-format and to
 * modern structured data layouts. Prefer explicit MOVE field-by-field.
 *
 * Detection: GenericStatementNode where verb is MOVE, ADD, or SUBTRACT and
 * the token immediately following the verb is CORRESPONDING or CORR.
 * The parser stores the verb in GenericStatementNode; the CORRESPONDING token
 * is captured in the raw token stream before the generic fallback consumes it,
 * so we detect it via the MoveStatementNode verb pattern in GenericStatement.
 *
 * Implementation note: the parser emits a GenericStatementNode for all verbs
 * not explicitly handled.  For MOVE/ADD/SUBTRACT the verb word is stored and
 * the full statement up to '.' is consumed.  We rely on the fact that the verb
 * recorded in GenericStatementNode.verb is the *first* keyword; we therefore
 * need a secondary flag.  Since the parser does not emit a dedicated
 * "CORRESPONDING" node we detect the pattern by walking the token stream
 * embedded in GenericStatementNode — but that stream is not stored.
 *
 * Practical solution: we emit a dedicated MoveCorrespondingStatement node type
 * reusing NodeType.MoveStatement, and we detect CORRESPONDING as a second-pass
 * inspection of GenericStatementNode.verb combined with an additional field.
 *
 * Since the current GenericStatementNode only stores the verb, we cannot
 * distinguish "MOVE A TO B" from "MOVE CORRESPONDING A TO B" using the AST
 * alone.  We therefore implement this rule as a token-stream scan over the
 * *raw* token sequence that is NOT available post-parse.
 *
 * --
 * Revised approach (pragmatic, within current AST):
 *
 * The parser's generic statement path captures the verb as the first word.
 * We extend the GenericStatementNode to carry an optional `hasCorresponding`
 * flag for MOVE/ADD/SUBTRACT statements — the parser sets it when CORR or
 * CORRESPONDING follows the verb.  This requires a small parser change.
 *
 * To avoid touching the parser for this rule alone we instead re-use a
 * pattern already present in the codebase: the rule walks GenericStatements
 * and checks whether the verb is a CORRESPONDING variant.  We store a boolean
 * `corresponding` on the node via an extended interface local to this rule.
 *
 * Because the current AST does not carry that bit, we add it to the parser
 * in a targeted, minimal way (see parser.ts patch notes) and expose it on
 * GenericStatementNode via an optional `hasCorresponding` property added to
 * the type.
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

/** Extended view of GenericStatementNode with the optional flag set by the parser. */
interface GenericStmtWithCorr extends GenericStatementNode {
  hasCorresponding?: boolean;
}

function walkStatements(statements: AstNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.GenericStatement) {
      const gs = stmt as GenericStmtWithCorr;
      const verb = gs.verb.toUpperCase();
      if ((verb === 'MOVE' || verb === 'ADD' || verb === 'SUBTRACT') && gs.hasCorresponding) {
        diagnostics.push({
          ruleId,
          severity: 'info',
          message: `${verb} CORRESPONDING is fragile: adding or renaming a sub-field silently changes which fields are affected. Use explicit field-by-field ${verb} statements.`,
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

export const noMoveCorrespondingRule: LintRule = {
  id: 'no-move-corresponding',
  description: 'Disallow MOVE/ADD/SUBTRACT CORRESPONDING — fragile implicit field matching.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id);
    walkSections(unit.procedureDivision.sections, diagnostics, this.id);

    return diagnostics;
  },
};
