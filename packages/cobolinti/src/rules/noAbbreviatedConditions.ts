/**
 * Rule: no-abbreviated-conditions
 *
 * COBOL allows "abbreviated relational conditions" in IF and EVALUATE WHEN
 * clauses. For example:
 *
 *   IF WS-CODE = 1 OR 2 OR 3
 *
 * This looks like it means "if WS-CODE is 1, 2, or 3", and it does — but the
 * mechanism is non-obvious: each OR/AND that is not followed by a subject
 * inherits the subject and operator from the previous condition. The ambiguity
 * arises when mixing operators:
 *
 *   IF WS-X > 0 AND < 10    -- means WS-X > 0 AND WS-X < 10  (correct)
 *   IF WS-A = 1 OR WS-B     -- means WS-A = 1 OR WS-A = WS-B (surprising!)
 *
 * On IBM i, abbreviated conditions compile silently and produce incorrect
 * results when the programmer intended a full boolean expression. The safe
 * fix is to write out the full subject and operator in every branch.
 *
 * Detection heuristic: scan the conditionText of IF statements. If OR or AND
 * is followed directly by a literal or identifier WITHOUT a relational
 * operator (= < > <= >= <> NOT EQUAL LESS GREATER) in between, the condition
 * is likely abbreviated. This is a conservative check — it only fires when
 * there is at least one clear case of OR/AND <value> without an operator.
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

/** Relational operators and keywords that can follow OR/AND in a full condition. */
const REL_OPS = new Set([
  '=', '<', '>', '<=', '>=', '<>', 'NOT', 'EQUAL', 'LESS', 'GREATER',
  'POSITIVE', 'NEGATIVE', 'ZERO', 'NUMERIC', 'ALPHABETIC',
  'ALPHABETIC-LOWER', 'ALPHABETIC-UPPER',
]);

/**
 * Returns true when the condition text looks like an abbreviated condition.
 *
 * The heuristic: after OR or AND (optionally preceded by NOT), if the very
 * next token is a *numeric or string literal* (not a data name, not a
 * relational operator, not another connector), the condition is abbreviated.
 *
 * We deliberately exclude plain identifiers from triggering the rule because
 * "IF A = 1 OR B = 2" is fully spelled out — B is the subject of the second
 * branch. Only a bare literal like "OR 2" is unambiguously abbreviated.
 *
 * Tokenises on whitespace.
 */
function isAbbreviated(conditionText: string): boolean {
  const tokens = conditionText.trim().split(/\s+/);
  for (let i = 0; i < tokens.length - 1; i++) {
    const tok = tokens[i];
    if (tok === 'OR' || tok === 'AND') {
      // Skip a leading NOT
      let next = tokens[i + 1];
      if (next === 'NOT' && i + 2 < tokens.length) next = tokens[i + 2];
      // A numeric literal immediately after OR/AND is a clear abbreviation signal
      if (/^\d/.test(next) || next.startsWith("'") || next.startsWith('"')) {
        return true;
      }
    }
  }
  return false;
}

function walkStatements(
  statements: AstNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
): void {
  for (const stmt of statements) {
    if (stmt.type === NodeType.GenericStatement) {
      const gs = stmt as GenericStatementNode;
      if (gs.verb === 'IF' && gs.conditionText && isAbbreviated(gs.conditionText)) {
        diagnostics.push({
          ruleId,
          severity: 'warning',
          message: `IF statement appears to use an abbreviated relational condition: "${gs.conditionText}". Abbreviated conditions (e.g. "IF X = 1 OR 2") inherit the subject and operator from the previous branch, which is frequently misread. Write the full condition in each branch instead.`,
          range: stmt.range,
        });
      }
    }
  }
}

export const noAbbreviatedConditionsRule: LintRule = {
  id: 'no-abbreviated-conditions',
  description: 'Flag abbreviated relational conditions in IF statements (e.g. IF X = 1 OR 2); write the full condition in each branch.',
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
