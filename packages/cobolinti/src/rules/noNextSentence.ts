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
 * Detection: GenericStatementNode where verb is "NEXT". The parser emits it for
 * the two-word sequence NEXT SENTENCE, including when nested in an IF branch.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  GenericStatementNode,
  AstNode,
} from '../types.js';
import { walkUnit } from '../walker.js';

function checkStatement(stmt: AstNode, diagnostics: Diagnostic[], ruleId: string): void {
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

export const noNextSentenceRule: LintRule = {
  id: 'no-next-sentence',
  description: 'Disallow the obsolete NEXT SENTENCE statement; use CONTINUE.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkUnit(unit, stmt => checkStatement(stmt, diagnostics, this.id));


    return diagnostics;
  },
};
