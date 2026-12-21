/**
 * Rules: no-fall-through-evaluate / require-continue-in-when-other
 *
 * Both rules inspect EvaluateStatementNode.hasWhenOther.
 *
 * --- no-fall-through-evaluate ---
 * An EVALUATE statement without WHEN OTHER silently ignores any value that
 * does not match an explicit WHEN branch. This is a "fall-through" condition —
 * unhandled cases produce no diagnostic, no SQLCODE update, and no visible
 * side effect. On IBM i, where EVALUATE is commonly used for dispatch tables
 * and transaction routing, an unhandled case will cause the program to
 * continue executing the next statement after END-EVALUATE with the data
 * state unchanged. Adding WHEN OTHER (even with just CONTINUE) makes the
 * intent explicit.
 *
 * --- require-continue-in-when-other ---
 * This rule is the companion to no-fall-through-evaluate. Where the previous
 * rule flags the complete absence of WHEN OTHER, this rule is intentionally
 * NOT implemented as a separate check here, because we cannot distinguish
 * an empty WHEN OTHER from one containing CONTINUE without deeper statement
 * parsing inside the EVALUATE block. The two rules are therefore merged into
 * the single no-fall-through-evaluate rule, which flags EVALUATE blocks that
 * have no WHEN OTHER at all.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  EvaluateStatementNode,
  ParagraphNode,
  SectionNode,
  AstNode,
} from '../types.js';

function walkStatements(
  statements: AstNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.EvaluateStatement) {
      const ev = stmt as EvaluateStatementNode;
      if (!ev.hasWhenOther) {
        diagnostics.push({
          ruleId,
          severity: 'warning',
          message:
            'EVALUATE block has no WHEN OTHER clause. Unmatched values fall through silently. Add WHEN OTHER (at minimum with CONTINUE) to make unhandled cases explicit.',
          range: stmt.range,
        });
      }
    }
  }
}

export const noFallThroughEvaluateRule: LintRule = {
  id: 'no-fall-through-evaluate',
  description: 'Flag EVALUATE blocks without WHEN OTHER; unmatched values fall through silently.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    for (const para of unit.procedureDivision.paragraphs as ParagraphNode[]) {
      walkStatements(para.statements, diagnostics, this.id);
    }
    for (const section of unit.procedureDivision.sections as SectionNode[]) {
      for (const para of section.paragraphs) {
        walkStatements(para.statements, diagnostics, this.id);
      }
    }

    return diagnostics;
  },
};
