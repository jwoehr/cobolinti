/**
 * Rule: require-author
 *
 * The AUTHOR paragraph in the IDENTIFICATION DIVISION records who wrote the
 * program. On IBM i, where COBOL programs often live for decades and pass
 * through many hands, an AUTHOR entry gives future maintainers an immediate
 * point of contact and signals that the program was consciously owned at
 * creation time.
 *
 * The paragraph is optional in COBOL standards and many shops omit it, so
 * the default severity is 'hint' — it is a style nudge, not an error.
 *
 * Detection: flag programs that have an IDENTIFICATION DIVISION but no
 * AUTHOR paragraph (i.e. identificationDivision.author is undefined).
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
} from '../types.js';

export const requireAuthorRule: LintRule = {
  id: 'require-author',
  description: 'Encourage an AUTHOR paragraph in the IDENTIFICATION DIVISION for maintainability.',
  defaultSeverity: 'hint',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.identificationDivision) return diagnostics;

    if (!unit.identificationDivision.author) {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message:
          'No AUTHOR paragraph found in IDENTIFICATION DIVISION. Adding an AUTHOR entry documents ownership and aids future maintainers.',
        range: unit.identificationDivision.range,
      });
    }

    return diagnostics;
  },
};
