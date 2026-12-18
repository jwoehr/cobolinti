/**
 * Rule registry — exports all built-in rules and a default rule set.
 */

import { LintRule } from '../types.js';
import { noAlterRule } from './noAlter.js';
import { noUnqualifiedGotoRule } from './noUnqualifiedGoto.js';
import { noUnusedWorkingStorageRule } from './noUnusedWorkingStorage.js';
import { paragraphTooLongRule } from './paragraphTooLong.js';
import { requireStopRunRule } from './requireStopRun.js';
import { sqlMissingSqlcaRule } from './sqlMissingSqlca.js';

/** All built-in lint rules. */
export const ALL_RULES: LintRule[] = [
  noAlterRule,
  noUnqualifiedGotoRule,
  noUnusedWorkingStorageRule,
  paragraphTooLongRule,
  requireStopRunRule,
  sqlMissingSqlcaRule,
];

/** Map of rule id → rule, for fast lookup. */
export const RULE_MAP: Map<string, LintRule> = new Map(
  ALL_RULES.map(r => [r.id, r]),
);

export {
  noAlterRule,
  noUnqualifiedGotoRule,
  noUnusedWorkingStorageRule,
  paragraphTooLongRule,
  requireStopRunRule,
  sqlMissingSqlcaRule,
};
