/**
 * Rule: require-program-id
 *
 * On IBM i every source member should carry a PROGRAM-ID paragraph so the
 * compiled *MODULE or *PGM object name is explicit. Without PROGRAM-ID the
 * IBM i compiler derives the object name from the source member name, which
 * is a hidden, implicit dependency and breaks portability across libraries.
 *
 * The IdentificationDivisionNode.programId field is populated by the parser
 * whenever it finds "PROGRAM-ID. <name>." in the IDENTIFICATION DIVISION.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
} from '../types.js';

export const requireProgramIdRule: LintRule = {
  id: 'require-program-id',
  description: 'Require an explicit PROGRAM-ID paragraph in the IDENTIFICATION DIVISION.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];

    if (!unit.identificationDivision) {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: 'No IDENTIFICATION DIVISION found; PROGRAM-ID is required on IBM i.',
        range: unit.range,
      });
      return diagnostics;
    }

    if (!unit.identificationDivision.programId) {
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: 'PROGRAM-ID paragraph is missing. On IBM i the object name is derived from PROGRAM-ID; omitting it creates an implicit dependency on the source member name.',
        range: unit.identificationDivision.range,
      });
    }

    return diagnostics;
  },
};
