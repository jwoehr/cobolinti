/**
 * Rule: dynamic-call-literal
 *
 * On IBM i, CALL 'PROGRAM-NAME' is a static bind — the target is resolved at
 * compile time against the binding directory. CALL identifier is a dynamic
 * bind — the target is resolved at runtime, which prevents activation group
 * optimizations, complicates impact analysis, and can produce hard-to-diagnose
 * runtime errors if the target is not found.
 *
 * This rule flags CALL statements whose target is a data-item identifier
 * (dynamic call) rather than a string literal (static call).
 *
 * Note: dynamic calls are sometimes intentional (e.g., dispatch tables). The
 * rule is therefore 'info' by default and can be suppressed per file via config.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  CallStatementNode,
  ParagraphNode,
  SectionNode,
  AstNode,
} from '../types.js';

function walkStatements(statements: AstNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.CallStatement) {
      const call = stmt as CallStatementNode;
      if (!call.isStatic) {
        diagnostics.push({
          ruleId,
          severity: 'info',
          message: `CALL with dynamic target "${call.target}" prevents static binding. Prefer CALL 'LITERAL-NAME' for static resolution on IBM i.`,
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

export const dynamicCallLiteralRule: LintRule = {
  id: 'dynamic-call-literal',
  description: 'Flag CALL statements with identifier (dynamic) targets; prefer CALL literal for static IBM i binding.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    walkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id);
    walkSections(unit.procedureDivision.sections, diagnostics, this.id);

    return diagnostics;
  },
};
