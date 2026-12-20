/**
 * Rule: no-short-paragraph-name
 *
 * Paragraph names that are very short (one or two characters, e.g. "A.",
 * "B.", "AA.") carry no semantic meaning and make programs harder to navigate
 * and maintain. On IBM i, where programs may be searched by paragraph name
 * via FIND or grep, a one-letter paragraph name is effectively invisible
 * in search results.
 *
 * This rule flags paragraph names with fewer than three characters. The
 * threshold is configurable via options.min (default: 3).
 *
 * Note: digit-prefixed paragraph names like "0010-INIT" cannot be detected
 * by this linter because the lexer classifies digit-leading tokens as numeric
 * literals, so the parser never sees them as paragraph headers. This rule
 * targets a different but equally common pattern of uninformative naming.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  ParagraphNode,
  SectionNode,
} from '../types.js';

export const DEFAULT_MIN_PARAGRAPH_NAME_LENGTH = 3;

function checkParagraphs(
  paragraphs: ParagraphNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
  min: number,
): void {
  for (const para of paragraphs) {
    if (para.name.length < min) {
      diagnostics.push({
        ruleId,
        severity: 'info',
        message: `Paragraph name "${para.name}" is only ${para.name.length} character(s) long. Use a descriptive name of at least ${min} characters to improve readability and searchability.`,
        range: para.range,
      });
    }
  }
}

export const noShortParagraphNameRule: LintRule = {
  id: 'no-short-paragraph-name',
  description: 'Flag paragraph names shorter than 3 characters (configurable via options.min); use descriptive names.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit, options?: Record<string, unknown>): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    const min =
      typeof options?.min === 'number'
        ? options.min
        : DEFAULT_MIN_PARAGRAPH_NAME_LENGTH;

    checkParagraphs(unit.procedureDivision.paragraphs, diagnostics, this.id, min);
    for (const section of unit.procedureDivision.sections as SectionNode[]) {
      checkParagraphs(section.paragraphs, diagnostics, this.id, min);
    }

    return diagnostics;
  },
};
