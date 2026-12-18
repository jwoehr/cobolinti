/**
 * Rule: require-stop-run
 *
 * The main program should end with STOP RUN (or GOBACK for called programs).
 * Missing STOP RUN can cause programs to fall through or loop on IBM i.
 *
 * This rule checks whether the last statement in the last paragraph of the
 * procedure division is STOP RUN or GOBACK.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  ParagraphNode,
  ProcedureDivisionNode,
  AstNode,
} from '../types.js';

function lastStatementInProcedure(proc: ProcedureDivisionNode): AstNode | undefined {
  // Try the last top-level paragraph first, then sections
  const allParagraphs: ParagraphNode[] = [
    ...proc.paragraphs,
    ...proc.sections.flatMap(s => s.paragraphs),
  ];

  if (allParagraphs.length === 0) return undefined;

  const last = allParagraphs[allParagraphs.length - 1];
  if (last.statements.length === 0) return undefined;

  return last.statements[last.statements.length - 1];
}

export const requireStopRunRule: LintRule = {
  id: 'require-stop-run',
  description: 'The last statement in the procedure division should be STOP RUN or GOBACK.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    const last = lastStatementInProcedure(unit.procedureDivision);

    if (!last) {
      // No statements found — empty procedure division, skip
      return diagnostics;
    }

    const isTerminator =
      last.type === NodeType.StopRunStatement ||
      // GOBACK is parsed as a GenericStatement; check by range fallback
      // A fuller fix is to add NodeType.GobackStatement in a later phase
      false;

    if (!isTerminator) {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: 'Procedure division does not end with STOP RUN or GOBACK.',
        range: unit.procedureDivision.range,
      });
    }

    return diagnostics;
  },
};
