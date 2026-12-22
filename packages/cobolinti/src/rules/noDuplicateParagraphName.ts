/**
 * Rule: no-duplicate-paragraph-name
 *
 * Two paragraphs with the same name in the same section (or both outside any
 * section) make every reference to that name ambiguous, and the compiler
 * rejects the program. Two sections with the same name are an error for the
 * same reason. Paragraphs with the same name in different sections are legal
 * and are not reported.
 */

import { CompilationUnit, Diagnostic, LintRule, ParagraphNode, SectionNode } from '../types.js';

export const noDuplicateParagraphNameRule: LintRule = {
  id: 'no-duplicate-paragraph-name',
  description: 'Flag paragraphs or sections that reuse a name already defined in the same scope.',
  defaultSeverity: 'error',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    const proc = unit.procedureDivision;
    if (!proc) return diagnostics;

    const report = (node: ParagraphNode | SectionNode, kind: string, scope: string): void => {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `Duplicate ${kind} name "${node.name}" in ${scope}. References to it are ambiguous.`,
        range: node.range,
      });
    };

    const checkParagraphs = (paragraphs: ParagraphNode[], scope: string): void => {
      const seen = new Set<string>();
      for (const p of paragraphs) {
        const name = p.name.toUpperCase();
        if (seen.has(name)) report(p, 'paragraph', scope);
        seen.add(name);
      }
    };

    checkParagraphs(proc.paragraphs, 'the procedure division');

    const sections = new Set<string>();
    for (const section of proc.sections) {
      const name = section.name.toUpperCase();
      if (sections.has(name)) report(section, 'section', 'the procedure division');
      sections.add(name);
      checkParagraphs(section.paragraphs, `section "${section.name}"`);
    }
    return diagnostics;
  },
};
