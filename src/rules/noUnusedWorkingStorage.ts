/**
 * Rule: no-unused-working-storage
 *
 * Reports WORKING-STORAGE data items (level 01, 05, 77) whose names do not
 * appear anywhere in the PROCEDURE DIVISION. FILLER items are exempt.
 *
 * Limitation (phase 1): reference detection is lexical — a name in a COPY
 * member or a dynamically constructed CALL argument will not be detected.
 * This is a known false-positive risk documented in the rule description.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  DataItemNode,
} from '../types.js';

export const noUnusedWorkingStorageRule: LintRule = {
  id: 'no-unused-working-storage',
  description: 'Report WORKING-STORAGE data items not referenced in the PROCEDURE DIVISION.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.dataDivision) return diagnostics;

    const checkItems = (items: DataItemNode[]): void => {
      for (const item of items) {
        // Skip FILLER and group items (level 01 without PIC might be group headers)
        if (item.name === 'FILLER') continue;
        // Level 66 (RENAMES) and 88 (condition names) — referencing rules differ
        if (item.level === 66 || item.level === 88) continue;
        // Only report if the parser marked it as not referenced
        if (item.referenced === false) {
          diagnostics.push({
            ruleId: this.id,
            severity: this.defaultSeverity,
            message: `Working-storage item "${item.name}" (level ${item.level}) is not referenced in the procedure division.`,
            range: item.range,
          });
        }
      }
    };

    checkItems(unit.dataDivision.workingStorage);

    return diagnostics;
  },
};
