/**
 * Public API re-exports for cobolinti.
 *
 * Consumers of the package as a library should import from here.
 */

// Core types
export type {
  Position,
  Range,
  Token,
  Diagnostic,
  Severity,
  LintRule,
  RuleConfig,
  LinterConfig,
  LintResult,
  CompilationUnit,
  AstNode,
  DataItemNode,
  ParagraphNode,
  SectionNode,
  ProcedureDivisionNode,
  GobackStatementNode,
  ExamineStatementNode,
  CallStatementNode,
  PerformStatementNode,
  GenericStatementNode,
  OpenStatementNode,
  CloseStatementNode,
  IfStatementNode,
  EvaluateStatementNode,
  EvaluateWhenNode,
  FileControlEntryNode,
  FileDescriptionNode,
  EnvironmentDivisionNode,
  ParseIssue,
  StatementBase,
  HandlerKind,
  HandlerPhrase,
  ExpressionNode,
  ConditionNode,
  RelationCondition,
  ClassCondition,
  SignCondition,
  ConditionNameCondition,
  CompoundCondition,
  NotCondition,
} from './types.js';

export { TokenType, NodeType, SourceFormat } from './types.js';

// Pipeline stages
export { tokenize } from './lexer.js';
export type { LexerResult } from './lexer.js';

export { preprocess } from './preprocessor.js';
export type { PreprocessorResult, CopyDirective } from './preprocessor.js';

export { parse, Parser } from './parser.js';

// AST walker
export { walkUnit, walkProcedureDivision, walkStatements, childStatements, collectParagraphs } from './walker.js';
export type { WalkContext, StatementVisitor } from './walker.js';

// Linter
export { Linter } from './linter.js';

// Rules
export {
  ALL_RULES,
  RULE_MAP,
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
} from './rules/index.js';
