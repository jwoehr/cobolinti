/**
 * Core shared types for cobolinti: tokens, AST nodes, diagnostics, and rules.
 */

// ---------------------------------------------------------------------------
// Source position
// ---------------------------------------------------------------------------

/** Zero-based line and column within the original source. */
export interface Position {
  /** Zero-based line index. */
  line: number;
  /** Zero-based column index. */
  column: number;
}

export interface Range {
  start: Position;
  end: Position;
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

export enum TokenType {
  // Structure / metadata
  SequenceNumber = 'SequenceNumber',    // cols 1-6 in fixed format
  IndicatorArea = 'IndicatorArea',       // col 7: ' ', '*', '/', 'D', '-'
  Comment = 'Comment',                   // * or / in indicator, or inline comment
  Continuation = 'Continuation',         // '-' in indicator area
  /**
   * Fixed format only: non-blank text past column 72. The value starts at
   * column 72 (the last code column) so a rule can tell whether a word straddles
   * the margin; the range starts at column 72 as well (0-based index 71).
   */
  OverflowText = 'OverflowText',

  // Compiler directives
  ProcessStatement = 'ProcessStatement', // IBM i PROCESS / >>DEFINE etc.
  FreeFormatToggle = 'FreeFormatToggle', // >>FREE or >>FIXED
  CopyStatement = 'CopyStatement',       // COPY or /COPY or /INCLUDE
  ExecSql = 'ExecSql',                   // EXEC SQL ... END-EXEC
  ExecCics = 'ExecCics',                 // EXEC CICS ... END-EXEC

  // Language keywords (a selection used by the parser/rules)
  Keyword = 'Keyword',
  Identifier = 'Identifier',
  Literal = 'Literal',                   // numeric or alphanumeric literal
  Operator = 'Operator',                 // arithmetic / relational
  Punctuation = 'Punctuation',           // . , ( ) :
  EOF = 'EOF',
}

export interface Token {
  type: TokenType;
  value: string;
  range: Range;
}

// ---------------------------------------------------------------------------
// Source format
// ---------------------------------------------------------------------------

export enum SourceFormat {
  /** Columns 1-6 sequence, 7 indicator, 8-72 code, 73-80 ident. */
  Fixed = 'Fixed',
  /** No column significance; full line available for code. */
  Free = 'Free',
}

// ---------------------------------------------------------------------------
// AST nodes
// ---------------------------------------------------------------------------

export enum NodeType {
  // Divisions
  IdentificationDivision = 'IdentificationDivision',
  EnvironmentDivision = 'EnvironmentDivision',
  DataDivision = 'DataDivision',
  ProcedureDivision = 'ProcedureDivision',

  // Identification division entries
  ProgramId = 'ProgramId',
  Author = 'Author',

  // Data division sections
  WorkingStorageSection = 'WorkingStorageSection',
  LocalStorageSection = 'LocalStorageSection',
  FileSection = 'FileSection',
  LinkageSection = 'LinkageSection',

  // Data items
  DataItem = 'DataItem',

  // Procedure division
  Paragraph = 'Paragraph',
  Section = 'Section',
  Sentence = 'Sentence',

  // Statements
  MoveStatement = 'MoveStatement',
  PerformStatement = 'PerformStatement',
  CallStatement = 'CallStatement',
  GoToStatement = 'GoToStatement',
  AlterStatement = 'AlterStatement',
  StopRunStatement = 'StopRunStatement',
  GobackStatement = 'GobackStatement',
  ExamineStatement = 'ExamineStatement',
  EvaluateStatement = 'EvaluateStatement',
  IfStatement = 'IfStatement',
  ExecSqlStatement = 'ExecSqlStatement',
  ExecCicsStatement = 'ExecCicsStatement',
  GenericStatement = 'GenericStatement',
  OpenStatement = 'OpenStatement',
  CloseStatement = 'CloseStatement',

  // Nested constructs
  EvaluateWhen = 'EvaluateWhen',

  // Environment and data division entries
  FileControlEntry = 'FileControlEntry',
  FileDescription = 'FileDescription',

  // Compilation unit
  CompilationUnit = 'CompilationUnit',
}

/** Base for all AST nodes. */
export interface AstNode {
  type: NodeType;
  range: Range;
}

export interface CompilationUnit extends AstNode {
  type: NodeType.CompilationUnit;
  sourceFormat: SourceFormat;
  processOptions: string[];
  /**
   * The full preprocessed token stream, stored so that rules needing
   * token-level data (e.g. raw literal delimiters) can access it.
   */
  tokens?: Token[];
  identificationDivision?: IdentificationDivisionNode;
  environmentDivision?: EnvironmentDivisionNode;
  dataDivision?: DataDivisionNode;
  procedureDivision?: ProcedureDivisionNode;
  /**
   * Places where the parser fell back to error recovery. The linter and the
   * LSP server ignore this list; the differential harness counts it.
   */
  parseIssues?: ParseIssue[];
}

/** A location where the parser recovered from input it could not parse. */
export interface ParseIssue {
  message: string;
  range: Range;
}

export interface FileControlEntryNode extends AstNode {
  type: NodeType.FileControlEntry;
  /** File name from the SELECT clause (uppercased). */
  name: string;
  /** Text after ASSIGN [TO] (uppercased, space separated). */
  assignTo?: string;
  organization?: string;
  accessMode?: string;
  recordKey?: string;
  fileStatus?: string;
}

export interface EnvironmentDivisionNode extends AstNode {
  type: NodeType.EnvironmentDivision;
  /** True when SPECIAL-NAMES contains DECIMAL-POINT IS COMMA. */
  decimalPointIsComma: boolean;
  /** SELECT entries from FILE-CONTROL. */
  fileControl: FileControlEntryNode[];
}

export interface FileDescriptionNode extends AstNode {
  type: NodeType.FileDescription;
  /** FD for a file description, SD for a sort description. */
  kind: 'FD' | 'SD';
  name: string;
}

export interface IdentificationDivisionNode extends AstNode {
  type: NodeType.IdentificationDivision;
  programId?: string;
  /** Value of the AUTHOR paragraph, if present. */
  author?: string;
}

export interface DataItemNode extends AstNode {
  type: NodeType.DataItem;
  level: number;
  name: string;
  /** True if the item appears to be referenced somewhere in the procedure division. */
  referenced?: boolean;
  picClause?: string;
  /** Normalised USAGE clause value, e.g. "BINARY", "COMP-3", "DISPLAY", "INDEX". */
  usageClause?: string;
  /** The name of the item being redefined, when a REDEFINES clause is present. */
  redefines?: string;
  /** True when an OCCURS clause is present (table / array item). */
  hasOccurs?: boolean;
  /** True when OCCURS … INDEXED BY is present. */
  hasIndexedBy?: boolean;
  /** True when a GLOBAL clause is present on this item. */
  isGlobal?: boolean;
  /**
   * The raw value clause text (uppercased tokens joined by spaces), if present.
   * e.g. "ALL SPACES", "'ABC'", "ZERO", "HIGH-VALUES".
   */
  valueClause?: string;
  /** Data name given in OCCURS ... DEPENDING ON (uppercased). */
  dependingOn?: string;
  /** Target name of a level-66 RENAMES clause (uppercased). */
  renames?: string;
  /** True when a SYNCHRONIZED / SYNC clause is present. */
  isSynchronized?: boolean;
  /** True when a JUSTIFIED / JUST clause is present. */
  isJustified?: boolean;
  /** True when BLANK WHEN ZERO is present. */
  blankWhenZero?: boolean;
}

export interface DataDivisionNode extends AstNode {
  type: NodeType.DataDivision;
  workingStorage: DataItemNode[];
  localStorage: DataItemNode[];
  fileSection: DataItemNode[];
  linkage: DataItemNode[];
  /** FD and SD entries of the FILE SECTION. */
  fileDescriptions?: FileDescriptionNode[];
  /** Names (upper-case) from EXEC SQL INCLUDE name END-EXEC in the DATA DIVISION, e.g. SQLCA. */
  sqlIncludes?: string[];
}

export interface ParagraphNode extends AstNode {
  type: NodeType.Paragraph;
  name: string;
  /** Top-level statements of the paragraph. Nested statements are reached through the walker. */
  statements: AstNode[];
  /** The same statements grouped by full stop. */
  sentences?: SentenceNode[];
}

/** A list of statements ended by a full stop. */
export interface SentenceNode extends AstNode {
  type: NodeType.Sentence;
  statements: AstNode[];
}

export interface SectionNode extends AstNode {
  type: NodeType.Section;
  name: string;
  paragraphs: ParagraphNode[];
  /** Statements that appear after the section header and before its first paragraph. */
  leadingStatements?: AstNode[];
}

export interface ProcedureDivisionNode extends AstNode {
  type: NodeType.ProcedureDivision;
  sections: SectionNode[];
  /** Top-level paragraphs not inside a named section. */
  paragraphs: ParagraphNode[];
  /** True when PROCEDURE DIVISION USING is present (signals a called subprogram). */
  hasUsingPhrase?: boolean;
  /** Statements that appear before the first section or paragraph header. */
  leadingStatements?: AstNode[];
}

// ---------------------------------------------------------------------------
// Expressions and conditions
// ---------------------------------------------------------------------------

interface ExpressionBase {
  range: Range;
  /** Source tokens of the expression joined by single spaces. */
  text: string;
}

export interface LiteralExpression extends ExpressionBase {
  kind: 'literal';
  /** Numeric literal, alphanumeric literal or figurative constant. */
  literalKind: 'number' | 'string' | 'figurative';
}

export interface NameExpression extends ExpressionBase {
  kind: 'name';
  /** Uppercased data name (the first name of a qualified reference). */
  name: string;
  /** Uppercased qualifiers from OF / IN, innermost first. */
  qualifiers: string[];
  subscripts: ExpressionNode[];
  refMod?: { start: ExpressionNode; length?: ExpressionNode };
}

export interface FunctionExpression extends ExpressionBase {
  kind: 'function';
  name: string;
  args: ExpressionNode[];
}

export interface UnaryExpression extends ExpressionBase {
  kind: 'unary';
  op: '+' | '-';
  operand: ExpressionNode;
}

export interface BinaryExpression extends ExpressionBase {
  kind: 'binary';
  op: '+' | '-' | '*' | '/' | '**';
  left: ExpressionNode;
  right: ExpressionNode;
}

export type ExpressionNode =
  | LiteralExpression
  | NameExpression
  | FunctionExpression
  | UnaryExpression
  | BinaryExpression;

export type RelationalOperator = '=' | '<' | '>' | '<=' | '>=' | '<>';

interface ConditionBase {
  range: Range;
  /** Source tokens of the condition joined by single spaces. */
  text: string;
}

export interface RelationCondition extends ConditionBase {
  kind: 'relation';
  /** Null when the subject is inherited from an earlier relation (abbreviated). */
  left: ExpressionNode | null;
  /** Null when the operator is inherited from an earlier relation (abbreviated). */
  operator: RelationalOperator | null;
  /** True for the forms IS NOT EQUAL, NOT >, and so on; operator holds the positive form. */
  negated: boolean;
  right: ExpressionNode;
  /** True when the subject or the operator is inherited, as in "IF A = 1 OR 2". */
  abbreviated: boolean;
}

export interface ClassCondition extends ConditionBase {
  kind: 'class';
  subject: ExpressionNode;
  /** NUMERIC, ALPHABETIC, ALPHABETIC-LOWER or ALPHABETIC-UPPER. */
  className: string;
  negated: boolean;
}

export interface SignCondition extends ConditionBase {
  kind: 'sign';
  subject: ExpressionNode;
  sign: 'POSITIVE' | 'NEGATIVE' | 'ZERO';
  negated: boolean;
}

/** A bare name in a condition position, such as a level-88 condition name. */
export interface ConditionNameCondition extends ConditionBase {
  kind: 'condition-name';
  name: ExpressionNode;
}

export interface CompoundCondition extends ConditionBase {
  kind: 'compound';
  op: 'AND' | 'OR';
  left: ConditionNode;
  right: ConditionNode;
}

export interface NotCondition extends ConditionBase {
  kind: 'not';
  operand: ConditionNode;
}

export type ConditionNode =
  | RelationCondition
  | ClassCondition
  | SignCondition
  | ConditionNameCondition
  | CompoundCondition
  | NotCondition;

// ---------------------------------------------------------------------------
// Statements
// ---------------------------------------------------------------------------

/** Conditional phrases that carry an imperative statement list. */
export type HandlerKind =
  | 'SIZE ERROR' | 'NOT SIZE ERROR'
  | 'AT END' | 'NOT AT END'
  | 'INVALID KEY' | 'NOT INVALID KEY'
  | 'EXCEPTION' | 'NOT EXCEPTION'
  | 'OVERFLOW' | 'NOT OVERFLOW'
  | 'END-OF-PAGE' | 'NOT END-OF-PAGE'
  | 'WHEN';

export interface HandlerPhrase {
  kind: HandlerKind;
  range: Range;
  /** The condition of a SEARCH ... WHEN phrase. */
  condition?: ConditionNode;
  body: AstNode[];
}

/** Fields shared by every statement node. */
export interface StatementBase extends AstNode {
  /** Uppercased names of the operands the statement references. */
  operands?: string[];
  /** Conditional phrases such as ON SIZE ERROR or AT END. */
  handlers?: HandlerPhrase[];
  /** True when the node was produced by error recovery. */
  recovered?: boolean;
  /** True when the statement was closed by its own END-verb terminator (END-IF, END-READ, ...). */
  hasTerminator?: boolean;
}

export interface AlterStatementNode extends StatementBase {
  type: NodeType.AlterStatement;
}

export interface GoToStatementNode extends StatementBase {
  type: NodeType.GoToStatement;
  targets: string[];
  /** True when DEPENDING ON clause is present (computed GO TO — not flagged). */
  hasDepending: boolean;
}

export interface StopRunStatementNode extends StatementBase {
  type: NodeType.StopRunStatement;
}

export interface GobackStatementNode extends StatementBase {
  type: NodeType.GobackStatement;
}

export interface ExamineStatementNode extends StatementBase {
  type: NodeType.ExamineStatement;
}

export interface EvaluateWhenNode extends AstNode {
  type: NodeType.EvaluateWhen;
  /** True for WHEN OTHER. */
  isOther: boolean;
  /** Raw selector tokens joined by spaces (uppercased). */
  selectorText: string;
  body: AstNode[];
}

export interface EvaluateStatementNode extends StatementBase {
  type: NodeType.EvaluateStatement;
  /** True when at least one WHEN OTHER clause is present in the EVALUATE block. */
  hasWhenOther: boolean;
  /** The selection subjects, one per ALSO. */
  subjects?: ConditionNode[];
  whens?: EvaluateWhenNode[];
}

export interface IfStatementNode extends StatementBase {
  type: NodeType.IfStatement;
  /** Null when the condition could not be parsed. */
  condition: ConditionNode | null;
  thenBranch: AstNode[];
  elseBranch?: AstNode[];
}

export interface CallStatementNode extends StatementBase {
  type: NodeType.CallStatement;
  /** The call target — a string literal value (static) or an identifier name (dynamic). */
  target: string;
  /** True when the target is a string literal (static binding). False when it is an identifier (dynamic). */
  isStatic: boolean;
}

export interface PerformVarying {
  /** The index or counter name (uppercased). */
  name: string;
  from?: ExpressionNode;
  by?: ExpressionNode;
  until?: ConditionNode | null;
}

export interface PerformStatementNode extends StatementBase {
  type: NodeType.PerformStatement;
  /** Target paragraph/section name, if present. */
  target?: string;
  /** True when THRU / THROUGH clause is present. */
  hasThru: boolean;
  /** The last procedure name of a THRU range. */
  thruTarget?: string;
  /** True for an inline PERFORM ... END-PERFORM. */
  isInline?: boolean;
  /** The repeat count of a TIMES phrase. */
  times?: ExpressionNode;
  until?: ConditionNode | null;
  /** WITH TEST AFTER. */
  testAfter?: boolean;
  /** VARYING followed by AFTER phrases, outermost first. */
  varying?: PerformVarying[];
  /** The statements of an inline PERFORM. */
  body?: AstNode[];
}

export interface GenericStatementNode extends StatementBase {
  type: NodeType.GenericStatement;
  /** The uppercased first keyword/identifier of the statement. */
  verb: string;
  /**
   * True when the word immediately following the verb is CORRESPONDING or CORR.
   * Set for MOVE, ADD, and SUBTRACT statements only.
   */
  hasCorresponding?: boolean;
  /** The right-hand side of a COMPUTE statement. */
  expression?: ExpressionNode;
}

export interface ExecSqlStatementNode extends StatementBase {
  type: NodeType.ExecSqlStatement;
  body: string;
}

export interface OpenStatementNode extends StatementBase {
  type: NodeType.OpenStatement;
  /** File names (uppercased) opened by this statement. */
  fileNames: string[];
}

export interface CloseStatementNode extends StatementBase {
  type: NodeType.CloseStatement;
  /** File names (uppercased) closed by this statement. */
  fileNames: string[];
}

// ---------------------------------------------------------------------------
// Diagnostics
// ---------------------------------------------------------------------------

export type Severity = 'error' | 'warning' | 'info' | 'hint';

export interface Diagnostic {
  ruleId: string;
  severity: Severity;
  message: string;
  range: Range;
  /** Source file path, populated by the linter before returning results. */
  file?: string;
}

// ---------------------------------------------------------------------------
// Rule interface
// ---------------------------------------------------------------------------

export interface LintRule {
  /** Unique kebab-case identifier, e.g. "no-alter". */
  id: string;
  /** Short human-readable description. */
  description: string;
  /** Default severity. Can be overridden via config. */
  defaultSeverity: Severity;
  /**
   * Run the rule against a parsed compilation unit.
   * @param unit   The parsed AST.
   * @param options Rule-specific options from config (may be undefined).
   */
  check(unit: CompilationUnit, options?: Record<string, unknown>): Diagnostic[];
}

// ---------------------------------------------------------------------------
// Linter configuration
// ---------------------------------------------------------------------------

export interface RuleConfig {
  /** 'off' disables the rule; otherwise overrides the default severity. */
  severity: Severity | 'off';
  /** Optional rule-specific options (e.g. max paragraph length). */
  options?: Record<string, unknown>;
}

export interface LinterConfig {
  /** Directories / files to treat as copybook search paths. */
  copybookPaths?: string[];
  /** Override rule severities or disable rules. Key is rule id. */
  rules?: Record<string, RuleConfig>;
  /** Source format to assume when not auto-detected (default: Fixed). */
  defaultFormat?: SourceFormat;
}

// ---------------------------------------------------------------------------
// Linter result
// ---------------------------------------------------------------------------

export interface LintResult {
  file: string;
  diagnostics: Diagnostic[];
}
