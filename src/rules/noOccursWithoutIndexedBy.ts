/**
 * Rule: no-occurs-without-indexed-by
 *
 * On IBM i (ILE COBOL), table elements declared with OCCURS but accessed via
 * integer subscripts (e.g. TABLE(WS-IDX)) require runtime arithmetic to
 * compute the element address on every access. When INDEXED BY is present,
 * the compiler generates an INDEX data type whose internal representation is
 * the byte offset of the element, so SET and PERFORM VARYING with an index
 * are significantly faster than subscript arithmetic.
 *
 * This rule flags any data item that has an OCCURS clause but no INDEXED BY
 * clause. Items that are purely used as OCCURS DEPENDING ON targets (variable-
 * length) may be intentionally left without INDEXED BY, so the severity is
 * kept at 'info' to avoid noise.
 *
 * Level-66, 77, and 88 items cannot have OCCURS and are not checked.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  DataItemNode,
} from '../types.js';

const EXEMPT_LEVELS = new Set([66, 77, 88]);

function checkItems(
  items: DataItemNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
): void {
  for (const item of items) {
    if (EXEMPT_LEVELS.has(item.level)) continue;
    if (!item.hasOccurs) continue;
    if (item.hasIndexedBy) continue;

    diagnostics.push({
      ruleId,
      severity: 'info',
      message: `"${item.name}" has an OCCURS clause but no INDEXED BY. Adding INDEXED BY allows SET and PERFORM VARYING to use an INDEX type, which is faster than integer subscripts on IBM i.`,
      range: item.range,
    });
  }
}

export const noOccursWithoutIndexedByRule: LintRule = {
  id: 'no-occurs-without-indexed-by',
  description: 'Flag OCCURS tables without INDEXED BY; INDEX access is faster than subscripting on IBM i.',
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
