/**
 * Rule: paragraph-too-long
 *
 * Reports paragraphs that exceed a maximum number of statements.
 * Long paragraphs are a common maintainability smell in legacy COBOL.
 *
 * Default maximum: 50 statements. Configurable via rule options:
 *   "paragraph-too-long": { "severity": "info", "options": { "max": 30 } }
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  ParagraphNode,
  SectionNode,
} from '../types.js';

export const DEFAULT_MAX_STATEMENTS = 50;

function checkParagraph(
  para: ParagraphNode,
  max: number,
  ruleId: string,
  diagnostics: Diagnostic[],
): void {
  if (para.statements.length > max) {
    diagnostics.push({
      ruleId,
      severity: 'info',
      message: `Paragraph "${para.name}" has ${para.statements.length} statements (maximum ${max}). Consider breaking it into smaller paragraphs.`,
      range: para.range,
    });
  }
}

export const paragraphTooLongRule: LintRule = {
  id: 'paragraph-too-long',
  description: `Report paragraphs exceeding ${DEFAULT_MAX_STATEMENTS} statements (configurable via options.max).`,
  defaultSeverity: 'info',

  check(unit: CompilationUnit, options?: Record<string, unknown>): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    const max =
      typeof options?.['max'] === 'number'
        ? (options['max'] as number)
        : DEFAULT_MAX_STATEMENTS;

    for (const para of unit.procedureDivision.paragraphs) {
      checkParagraph(para, max, this.id, diagnostics);
    }
    for (const section of unit.procedureDivision.sections) {
      for (const para of (section as SectionNode).paragraphs) {
        checkParagraph(para, max, this.id, diagnostics);
      }
    }

    return diagnostics;
  },
};
