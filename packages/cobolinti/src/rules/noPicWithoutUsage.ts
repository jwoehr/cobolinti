/**
 * Rule: no-pic-without-usage
 *
 * On IBM i (ILE COBOL), numeric data items without an explicit USAGE clause
 * default to DISPLAY format — each decimal digit is stored as a single EBCDIC
 * byte (zoned decimal). This is almost never what is intended for computation,
 * and it wastes storage and CPU cycles compared to BINARY (COMP-4/COMP-5) or
 * PACKED-DECIMAL (COMP-3).
 *
 * This rule flags level-01, level-02 through level-49 (elementary) data items
 * that have:
 *   - A PIC clause containing at least one '9' (numeric)
 *   - No explicit USAGE clause
 *
 * Items with PIC X / A (alphanumeric/alphabetic) are exempt — DISPLAY is
 * correct for those. FILLER items and 66/77/88 level items are also exempt.
 *
 * The DataItemNode.usageClause field is populated by the updated parser.
 */

import {
  CompilationUnit,
  Diagnostic,
  LintRule,
  DataItemNode,
} from '../types.js';

/**
 * Returns true for a pure numeric PIC (9, S, V, P only). Numeric-edited
 * pictures (Z * B 0 / , . + - $ CR DB) are excluded: they are always
 * USAGE DISPLAY and cannot take BINARY or PACKED-DECIMAL.
 */
function isNumericPic(pic: string): boolean {
  // Drop repeat counts such as (10) so their digits are not read as '0' insertion,
  // and the trailing sentence period.
  const upper = pic.toUpperCase().replace(/\(\d+\)/g, '').replace(/\.$/, '');
  if (/[Z*B0/,.+\-$]|CR|DB/.test(upper)) return false;
  return /9/.test(upper) && !/X/.test(upper) && !/A/.test(upper);
}

/** Levels exempt from this rule. */
const EXEMPT_LEVELS = new Set([66, 77, 88]);

function checkItems(items: DataItemNode[], diagnostics: Diagnostic[], ruleId: string): void {
  for (const item of items) {
    if (EXEMPT_LEVELS.has(item.level)) continue;
    if (item.name === 'FILLER') continue;
    if (!item.picClause) continue;
    if (!isNumericPic(item.picClause)) continue;
    if (item.usageClause) continue; // explicit USAGE present — OK

    diagnostics.push({
      ruleId,
      severity: 'info',
      message: `"${item.name}" has a numeric PIC (${item.picClause}) but no USAGE clause. On IBM i, the default is USAGE DISPLAY (zoned decimal), which is slower and larger than BINARY (COMP-4) or PACKED-DECIMAL (COMP-3). Add an explicit USAGE clause.`,
      range: item.range,
    });
  }
}

export const noPicWithoutUsageRule: LintRule = {
  id: 'no-pic-without-usage',
  description: 'Flag numeric PIC items without an explicit USAGE clause (defaults to slow DISPLAY on IBM i).',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.dataDivision) return diagnostics;

    checkItems(unit.dataDivision.workingStorage, diagnostics, this.id);
    checkItems(unit.dataDivision.localStorage, diagnostics, this.id);
    checkItems(unit.dataDivision.linkage, diagnostics, this.id);

    return diagnostics;
  },
};
