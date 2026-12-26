/**
 * Rule registry — exports all built-in rules and a default rule set.
 */

import { LintRule } from '../types.js';
import { noAlterRule } from './noAlter.js';
import { noExamineRule } from './noExamine.js';
import { noLevel77Rule } from './noLevel77.js';
import { noUnqualifiedGotoRule } from './noUnqualifiedGoto.js';
import { noUnusedWorkingStorageRule } from './noUnusedWorkingStorage.js';
import { paragraphTooLongRule } from './paragraphTooLong.js';
import { requireStopRunRule } from './requireStopRun.js';
import { sqlMissingSqlcaRule } from './sqlMissingSqlca.js';
import { dynamicCallLiteralRule } from './dynamicCallLiteral.js';
import { noPerformThruRule } from './noPerformThru.js';
import { noMoveCorrespondingRule } from './noMoveCorresponding.js';
import { requireProgramIdRule } from './requireProgramId.js';
import { noNextSentenceRule } from './noNextSentence.js';
import { noOpenWithoutCloseRule } from './noOpenWithoutClose.js';
import { noPicWithoutUsageRule } from './noPicWithoutUsage.js';
import { sqlSelectStarRule } from './sqlSelectStar.js';
import { sqlMissingWheneverRule } from './sqlMissingWhenever.js';
import { noRedefinesOn01Rule } from './noRedefinesOn01.js';
import { noOccursWithoutIndexedByRule } from './noOccursWithoutIndexedBy.js';
import { requireAuthorRule } from './requireAuthor.js';
import { noGlobalDataRule } from './noGlobalData.js';
import { noStringUnstringRule } from './noStringUnstring.js';
import { noComputeWithoutOnSizeErrorRule } from './noComputeWithoutOnSizeError.js';
import { noAbbreviatedConditionsRule } from './noAbbreviatedConditions.js';
import { noShortParagraphNameRule } from './noShortParagraphName.js';
import { noHighLevelValueAllRule } from './noHighLevelValueAll.js';
import { noGobackInSubprogramRule } from './noGobackInSubprogram.js';
import { noFallThroughEvaluateRule } from './noFallThroughEvaluate.js';
import { consistentQuoteStyleRule } from './consistentQuoteStyle.js';
import { requireFileStatusRule } from './requireFileStatus.js';
import { noIoWithoutHandlerRule } from './noIoWithoutHandler.js';
import { noUndefinedParagraphRule } from './noUndefinedParagraph.js';
import { noUnusedParagraphRule } from './noUnusedParagraph.js';
import { noDuplicateParagraphNameRule } from './noDuplicateParagraphName.js';
import { noCallWithoutOnExceptionRule } from './noCallWithoutOnException.js';
import { noUnreachableCodeRule } from './noUnreachableCode.js';
import { noTextPastColumn72Rule } from './noTextPastColumn72.js';
import { sqlUpdateDeleteWithoutWhereRule } from './sqlUpdateDeleteWithoutWhere.js';
import { sqlUndefinedHostVariableRule } from './sqlUndefinedHostVariable.js';
import { noStringWithoutOnOverflowRule } from './noStringWithoutOnOverflow.js';
import { noSearchWithoutAtEndRule } from './noSearchWithoutAtEnd.js';
import { noQcmdexcDynamicRule } from './noQcmdexcDynamic.js';
import { noIoOnUnopenedFileRule } from './noIoOnUnopenedFile.js';
import { requireScopeTerminatorsRule } from './requireScopeTerminators.js';
import { parseIssueRule } from './parseIssue.js';

/** All built-in lint rules. */
export const ALL_RULES: LintRule[] = [
  noAlterRule,
  noExamineRule,
  noLevel77Rule,
  noUnqualifiedGotoRule,
  noUnusedWorkingStorageRule,
  paragraphTooLongRule,
  requireStopRunRule,
  sqlMissingSqlcaRule,
  dynamicCallLiteralRule,
  noPerformThruRule,
  noMoveCorrespondingRule,
  requireProgramIdRule,
  noNextSentenceRule,
  noOpenWithoutCloseRule,
  noPicWithoutUsageRule,
  sqlSelectStarRule,
  sqlMissingWheneverRule,
  noRedefinesOn01Rule,
  noOccursWithoutIndexedByRule,
  requireAuthorRule,
  noGlobalDataRule,
  noStringUnstringRule,
  noComputeWithoutOnSizeErrorRule,
  noAbbreviatedConditionsRule,
  noShortParagraphNameRule,
  noHighLevelValueAllRule,
  noGobackInSubprogramRule,
  noFallThroughEvaluateRule,
  consistentQuoteStyleRule,
  requireFileStatusRule,
  noIoWithoutHandlerRule,
  noUndefinedParagraphRule,
  noUnusedParagraphRule,
  noDuplicateParagraphNameRule,
  noCallWithoutOnExceptionRule,
  noUnreachableCodeRule,
  noTextPastColumn72Rule,
  sqlUpdateDeleteWithoutWhereRule,
  sqlUndefinedHostVariableRule,
  noStringWithoutOnOverflowRule,
  noSearchWithoutAtEndRule,
  noQcmdexcDynamicRule,
  noIoOnUnopenedFileRule,
  requireScopeTerminatorsRule,
  parseIssueRule,
];

/** Map of rule id → rule, for fast lookup. */
export const RULE_MAP: Map<string, LintRule> = new Map(
  ALL_RULES.map(r => [r.id, r]),
);

export {
  noAlterRule,
  noExamineRule,
  noLevel77Rule,
  noUnqualifiedGotoRule,
  noUnusedWorkingStorageRule,
  paragraphTooLongRule,
  requireStopRunRule,
  sqlMissingSqlcaRule,
  dynamicCallLiteralRule,
  noPerformThruRule,
  noMoveCorrespondingRule,
  requireProgramIdRule,
  noNextSentenceRule,
  noOpenWithoutCloseRule,
  noPicWithoutUsageRule,
  sqlSelectStarRule,
  sqlMissingWheneverRule,
  noRedefinesOn01Rule,
  noOccursWithoutIndexedByRule,
  requireAuthorRule,
  noGlobalDataRule,
  noStringUnstringRule,
  noComputeWithoutOnSizeErrorRule,
  noAbbreviatedConditionsRule,
  noShortParagraphNameRule,
  noHighLevelValueAllRule,
  noGobackInSubprogramRule,
  noFallThroughEvaluateRule,
  consistentQuoteStyleRule,
  requireFileStatusRule,
  noIoWithoutHandlerRule,
  noUndefinedParagraphRule,
  noUnusedParagraphRule,
  noDuplicateParagraphNameRule,
  noCallWithoutOnExceptionRule,
  noUnreachableCodeRule,
  noTextPastColumn72Rule,
  sqlUpdateDeleteWithoutWhereRule,
  sqlUndefinedHostVariableRule,
  noStringWithoutOnOverflowRule,
  noSearchWithoutAtEndRule,
  noQcmdexcDynamicRule,
  noIoOnUnopenedFileRule,
  requireScopeTerminatorsRule,
  parseIssueRule,
};
