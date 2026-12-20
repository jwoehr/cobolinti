/**
 * Rule: no-high-level-value-all
 *
 * The VALUE ALL clause on a data item sets every byte of the item's storage
 * to the fill character. For example:
 *
 *   01 WS-BUFFER PIC X(100) VALUE ALL '*'.
 *
 * When used on a group item, VALUE ALL sets every subordinate field's bytes
 * to the fill character regardless of their individual PIC types. This is a
 * portability hazard between EBCDIC code pages (the fill character's encoding
 * differs between CCSID 37 and 290, for instance) and can silently produce
 * invalid numeric data in subordinate numeric fields.
 *
 * This rule flags level-01 and elementary items that have VALUE ALL in their
 * value clause. Single-character fill values on simple alphanumeric items
 * (e.g. PIC X) are common and benign — this rule fires only on items with a
 * multi-byte PIC (length > 1) or on group items (no PIC clause), where the
 * byte-stuffing behaviour is most likely to cause unexpected results.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  DataItemNode,
} from '../types.js';

/** Returns true when the value clause is a VALUE ALL expression. */
function isValueAll(valueClause: string): boolean {
  return /^ALL\b/i.test(valueClause);
}

/** Returns true when the PIC clause describes a multi-byte item. */
function isMultiBytePic(pic: string | undefined): boolean {
  if (!pic) return true; // group item — no PIC
  // Single-character PIC X or PIC A: not flagged (VALUE ALL 'x' is benign)
  if (/^[XA]$/.test(pic.toUpperCase())) return false;
  return true;
}

function checkItems(
  items: DataItemNode[],
  diagnostics: Diagnostic[],
  ruleId: string,
): void {
  for (const item of items) {
    if (!item.valueClause) continue;
    if (!isValueAll(item.valueClause)) continue;
    if (!isMultiBytePic(item.picClause)) continue;

    diagnostics.push({
      ruleId,
      severity: 'warning',
      message: `"${item.name}" uses VALUE ALL, which sets every byte to a fill character. On IBM i, this is EBCDIC code-page dependent and can corrupt subordinate numeric fields in group items. Use explicit VALUE clauses or INITIALIZE instead.`,
      range: item.range,
    });
  }
}

export const noHighLevelValueAllRule: LintRule = {
  id: 'no-high-level-value-all',
  description: 'Flag VALUE ALL on multi-byte or group items; EBCDIC byte-fill is code-page dependent and can corrupt numeric sub-fields.',
  defaultSeverity: 'warning',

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
