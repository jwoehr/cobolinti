/**
 * Rule: no-unreachable-code
 *
 * Statements that follow STOP RUN, GOBACK or an unconditional GO TO in the same
 * statement list never run: control has already left. The statement after the
 * terminator is reported once per list. A paragraph is only entered at its
 * first statement, so the check applies across the sentences of a paragraph as
 * well as inside an IF branch, an inline PERFORM, a WHEN body or a conditional
 * phrase.
 */

import {
  AstNode,
  CompilationUnit,
  Diagnostic,
  GoToStatementNode,
  LintRule,
  NodeType,
} from '../types.js';
import { childStatementLists, collectParagraphs } from '../walker.js';

function transfersControl(stmt: AstNode): boolean {
  if (stmt.type === NodeType.StopRunStatement || stmt.type === NodeType.GobackStatement) return true;
  if (stmt.type !== NodeType.GoToStatement) return false;
  const goTo = stmt as GoToStatementNode;
  return !goTo.hasDepending && goTo.targets.length > 0;
}

export const noUnreachableCodeRule: LintRule = {
  id: 'no-unreachable-code',
  description: 'Flag statements that follow STOP RUN, GOBACK or an unconditional GO TO in the same statement list.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    const proc = unit.procedureDivision;
    if (!proc) return diagnostics;

    const checkList = (statements: AstNode[]): void => {
      const stop = statements.findIndex(transfersControl);
      if (stop >= 0 && stop + 1 < statements.length) {
        diagnostics.push({
          ruleId: this.id,
          severity: this.defaultSeverity,
          message: 'Unreachable statement: control never gets past the STOP RUN, GOBACK or GO TO before it.',
          range: statements[stop + 1].range,
        });
      }
      for (const stmt of statements) {
        for (const nested of childStatementLists(stmt)) checkList(nested);
      }
    };

    checkList(proc.leadingStatements ?? []);
    for (const section of proc.sections) checkList(section.leadingStatements ?? []);
    for (const para of collectParagraphs(proc)) checkList(para.statements);
    return diagnostics;
  },
};
