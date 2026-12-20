/**
 * Rule: no-redefines-on-01
 *
 * A REDEFINES clause on a level-01 data item creates two independent views
 * of the same storage at the top-level group boundary. While valid COBOL,
 * top-level REDEFINES is a common source of aliasing bugs: changing data
 * through one name silently changes the value seen through the other name.
 * Level-01 REDEFINES also makes it harder for static analysis tools and
 * human reviewers to reason about data flow.
 *
 * Lower-level REDEFINES (e.g. level-05 within a group) are frequently
 * legitimate (e.g. overlay a character field with a numeric interpretation)
 * and are not flagged by this rule.
 *
 * This rule flags every level-01 data item that has a REDEFINES clause in
 * WORKING-STORAGE, LOCAL-STORAGE, FILE SECTION, or LINKAGE SECTION.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  DataItemNode,
} from '../types.js';

function checkItems(
  items: DataItemNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
): void {
  for (const item of items) {
    if (item.level === 1 && item.redefines) {
      diagnostics.push({
        ruleId,
        severity: 'info',
        message: `Level-01 item "${item.name}" redefines "${item.redefines}". Top-level REDEFINES creates hard-to-trace storage aliases; consider separate named items or a group structure instead.`,
        range: item.range,
      });
    }
  }
}

export const noRedefinesOn01Rule: LintRule = {
  id: 'no-redefines-on-01',
  description: 'Flag level-01 REDEFINES clauses; top-level storage aliasing is a common source of bugs.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.dataDivision) return diagnostics;

    checkItems(unit.dataDivision.workingStorage, diagnostics, this.id);
    checkItems(unit.dataDivision.localStorage, diagnostics, this.id);
    checkItems(unit.dataDivision.fileSection, diagnostics, this.id);
    checkItems(unit.dataDivision.linkage, diagnostics, this.id);

    return diagnostics;
  },
};
