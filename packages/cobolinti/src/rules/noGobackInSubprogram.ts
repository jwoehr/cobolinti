/**
 * Rule: no-goback-in-subprogram
 *
 * GOBACK is the IBM i ILE COBOL statement for returning control to the caller.
 * In a main program (one with no PROCEDURE DIVISION USING phrase), GOBACK and
 * STOP RUN are equivalent. In a called subprogram (one with PROCEDURE DIVISION
 * USING), GOBACK returns to the caller while STOP RUN ends the entire
 * activation group.
 *
 * The confusion arises when a programmer accidentally writes STOP RUN in a
 * subprogram (ending the activation group rather than returning) or uses
 * GOBACK in a main program expecting it to terminate the job (it does, but
 * only by coincidence in simple cases).
 *
 * This rule flags STOP RUN in programs that have a PROCEDURE DIVISION USING
 * phrase, since those programs are almost certainly subprograms where GOBACK
 * is the correct termination statement. STOP RUN in a subprogram ends the
 * entire activation group, which is usually not what is intended. EXIT PROGRAM
 * is the other way to return to the caller and is not flagged.
 *
 * Detection: if procedureDivision.hasUsingPhrase is true and any STOP RUN
 * statement appears in the program, emit a warning.
 */

import { CompilationUnit, Diagnostic, LintRule, NodeType } from '../types.js';
import { walkUnit } from '../walker.js';

export const noGobackInSubprogramRule: LintRule = {
  id: 'no-goback-in-subprogram',
  description: 'Flag STOP RUN in a subprogram (PROCEDURE DIVISION USING); use GOBACK or EXIT PROGRAM to return to the caller without ending the activation group.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;
    if (!unit.procedureDivision.hasUsingPhrase) return diagnostics;

    walkUnit(unit, stmt => {
      if (stmt.type !== NodeType.StopRunStatement) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message:
          'STOP RUN in a subprogram (PROCEDURE DIVISION USING) ends the entire activation group. Use GOBACK or EXIT PROGRAM to return control to the caller instead.',
        range: stmt.range,
      });
    });

    return diagnostics;
  },
};
