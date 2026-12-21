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
  environmentDivision?: AstNode;
  dataDivision?: DataDivisionNode;
  procedureDivision?: ProcedureDivisionNode;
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
}

export interface DataDivisionNode extends AstNode {
  type: NodeType.DataDivision;
  workingStorage: DataItemNode[];
  localStorage: DataItemNode[];
  fileSection: DataItemNode[];
  linkage: DataItemNode[];
}

export interface ParagraphNode extends AstNode {
  type: NodeType.Paragraph;
  name: string;
  statements: AstNode[];
}

export interface SectionNode extends AstNode {
  type: NodeType.Section;
  name: string;
  paragraphs: ParagraphNode[];
}

export interface ProcedureDivisionNode extends AstNode {
  type: NodeType.ProcedureDivision;
  sections: SectionNode[];
  /** Top-level paragraphs not inside a named section. */
  paragraphs: ParagraphNode[];
  /** True when PROCEDURE DIVISION USING is present (signals a called subprogram). */
  hasUsingPhrase?: boolean;
}

export interface AlterStatementNode extends AstNode {
  type: NodeType.AlterStatement;
}

export interface GoToStatementNode extends AstNode {
  type: NodeType.GoToStatement;
  targets: string[];
  /** True when DEPENDING ON clause is present (computed GO TO — not flagged). */
  hasDepending: boolean;
}

export interface StopRunStatementNode extends AstNode {
  type: NodeType.StopRunStatement;
}

export interface GobackStatementNode extends AstNode {
  type: NodeType.GobackStatement;
}

export interface ExamineStatementNode extends AstNode {
  type: NodeType.ExamineStatement;
}

export interface EvaluateStatementNode extends AstNode {
  type: NodeType.EvaluateStatement;
  /** True when at least one WHEN OTHER clause is present in the EVALUATE block. */
  hasWhenOther: boolean;
}

export interface CallStatementNode extends AstNode {
  type: NodeType.CallStatement;
  /** The call target — a string literal value (static) or an identifier name (dynamic). */
  target: string;
  /** True when the target is a string literal (static binding). False when it is an identifier (dynamic). */
  isStatic: boolean;
}

export interface PerformStatementNode extends AstNode {
  type: NodeType.PerformStatement;
  /** Target paragraph/section name, if present. */
  target?: string;
  /** True when THRU / THROUGH clause is present. */
  hasThru: boolean;
}

export interface GenericStatementNode extends AstNode {
  type: NodeType.GenericStatement;
  /** The uppercased first keyword/identifier of the statement. */
  verb: string;
  /**
   * True when the word immediately following the verb is CORRESPONDING or CORR.
   * Set for MOVE, ADD, and SUBTRACT statements only.
   */
  hasCorresponding?: boolean;
  /**
   * True when ON SIZE ERROR appears in the statement body.
   * Set for COMPUTE statements only.
   */
  hasOnSizeError?: boolean;
  /**
   * Raw uppercased condition tokens joined by spaces, for IF statements.
   * Captures everything between IF and the first THEN / statement verb / full stop.
   */
  conditionText?: string;
}

export interface ExecSqlStatementNode extends AstNode {
  type: NodeType.ExecSqlStatement;
  body: string;
}

export interface OpenStatementNode extends AstNode {
  type: NodeType.OpenStatement;
  /** File names (uppercased) opened by this statement. */
  fileNames: string[];
}

export interface CloseStatementNode extends AstNode {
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
