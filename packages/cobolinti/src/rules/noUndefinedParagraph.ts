/**
 * Rule: no-undefined-paragraph
 *
 * A PERFORM or GO TO that names a paragraph or section the program does not
 * define does not compile. The usual cause is a rename or a deleted paragraph
 * that left a caller behind.
 *
 * COPY members are not expanded, so the rule stays silent when the procedure
 * division contains a COPY directive: the missing name may be in the copybook.
 */

import { CompilationUnit, Diagnostic, LintRule } from '../types.js';
import { hasCopyInProcedureDivision } from '../walker.js';
import { collectTransferTargets, procedureUnits } from './procedureTargets.js';

export const noUndefinedParagraphRule: LintRule = {
  id: 'no-undefined-paragraph',
  description: 'Flag PERFORM and GO TO statements that name a paragraph or section the program does not define.',
  defaultSeverity: 'error',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision || hasCopyInProcedureDivision(unit)) return diagnostics;

    const defined = new Set(procedureUnits(unit).map(u => u.name.toUpperCase()));
    for (const target of collectTransferTargets(unit)) {
      if (defined.has(target.name)) continue;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `"${target.name}" is not a paragraph or section defined in this program.`,
        range: target.range,
      });
    }
    return diagnostics;
  },
};
