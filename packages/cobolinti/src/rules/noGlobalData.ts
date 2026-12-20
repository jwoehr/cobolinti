/**
 * Rule: no-global-data
 *
 * The GLOBAL clause on a data item makes it visible to all nested programs
 * and contained procedures without being passed through the USING phrase.
 * On IBM i, global data creates implicit shared state between programs in a
 * nested program stack, making data flow invisible to static analysis and
 * human readers. Changes to a GLOBAL item in one nested program silently
 * affect all other programs in the same run unit that share the name.
 *
 * This rule flags every data item that carries a GLOBAL clause in any data
 * section. Items in LINKAGE SECTION are exempt because they are explicitly
 * passed by reference and their intent is clear.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  DataItemNode,
} from '../types.js';

function checkItems(
  items: DataItemNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
): void {
  for (const item of items) {
    if (item.isGlobal) {
      diagnostics.push({
        ruleId,
        severity: 'warning',
        message: `"${item.name}" is declared GLOBAL. GLOBAL data creates implicit shared state between nested programs, making data flow invisible to static analysis. Pass data explicitly via USING instead.`,
        range: item.range,
      });
    }
  }
}

export const noGlobalDataRule: LintRule = {
  id: 'no-global-data',
  description: 'Flag GLOBAL data items; implicit shared state between nested programs is hard to reason about.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.dataDivision) return diagnostics;

    checkItems(unit.dataDivision.workingStorage, diagnostics, this.id);
    checkItems(unit.dataDivision.localStorage, diagnostics, this.id);
    checkItems(unit.dataDivision.fileSection, diagnostics, this.id);
    // Linkage section items are intentionally shared — exempt.

    return diagnostics;
  },
};
