/**
 * Rule: no-level-77
 *
 * Level-77 items are "independent elementary items" that offer no structural
 * advantage over level-01 items without subordinates. Their use is discouraged
 * in modern COBOL; a level-01 (or level-05 inside a group) is clearer and
 * more maintainable.
 *
 * IBM i COBOL still supports level-77, but many shops have coding standards
 * that forbid it in favour of explicit level-01 declarations.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  DataItemNode,
} from '../types.js';

export const noLevel77Rule: LintRule = {
  id: 'no-level-77',
  description: 'Disallow level-77 data items; use level-01 instead.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.dataDivision) return diagnostics;

    const checkItems = (items: DataItemNode[]): void => {
      for (const item of items) {
        if (item.level === 77) {
          diagnostics.push({
            ruleId: this.id,
            severity: this.defaultSeverity,
            message: `Level-77 item "${item.name}" should be replaced with a level-01 elementary item.`,
            range: item.range,
          });
        }
      }
    };

    checkItems(unit.dataDivision.workingStorage);
    checkItems(unit.dataDivision.localStorage);

    return diagnostics;
  },
};
