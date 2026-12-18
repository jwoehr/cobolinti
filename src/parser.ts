/**
 * IBM i COBOL parser.
 *
 * Consumes a preprocessed token stream and builds a CompilationUnit AST.
 *
 * This is a heuristic / best-effort parser rather than a fully spec-compliant
 * parser. Its goal is to produce enough structure for lint rules to operate on:
 *   - Division boundaries
 *   - Data items (level, name, PIC clause)
 *   - Paragraph and section boundaries
 *   - Statement-level recognition (ALTER, GO TO, STOP RUN, EXEC SQL, etc.)
 *
 * Full expression parsing and statement operand validation are out of scope
 * for phase 1 and can be added incrementally.
 */

import {
  Token,
  TokenType,
  NodeType,
  SourceFormat,
  CompilationUnit,
  IdentificationDivisionNode,
  DataDivisionNode,
  DataItemNode,
  ProcedureDivisionNode,
  ParagraphNode,
  SectionNode,
  AlterStatementNode,
  GoToStatementNode,
  StopRunStatementNode,
  ExecSqlStatementNode,
  AstNode,
  Range,
} from './types.js';

// ---------------------------------------------------------------------------
// Parser class
// ---------------------------------------------------------------------------

export class Parser {
  private tokens: Token[];
  private pos = 0;
  private sourceFormat: SourceFormat;
  private processOptions: string[];

  constructor(tokens: Token[], sourceFormat: SourceFormat, processOptions: string[]) {
    this.tokens = tokens;
    this.sourceFormat = sourceFormat;
    this.processOptions = processOptions;
  }

  // -------------------------------------------------------------------------
  // Token navigation helpers
  // -------------------------------------------------------------------------

  private peek(offset = 0): Token {
    const idx = this.pos + offset;
    return idx < this.tokens.length
      ? this.tokens[idx]
      : { type: TokenType.EOF, value: '', range: this.eofRange() };
  }

  private advance(): Token {
    const t = this.peek();
    if (t.type !== TokenType.EOF) this.pos++;
    return t;
  }

  private eofRange(): Range {
    const last = this.tokens[this.tokens.length - 1];
    return last ? last.range : { start: { line: 0, column: 0 }, end: { line: 0, column: 0 } };
  }

  /** Case-insensitive value match. */
  private matchValue(value: string, offset = 0): boolean {
    return this.peek(offset).value.toUpperCase() === value.toUpperCase();
  }

  /** Skip until we hit a token whose uppercased value is in the set. */
  private skipUntil(...values: string[]): void {
    const upper = new Set(values.map(v => v.toUpperCase()));
    while (this.peek().type !== TokenType.EOF && !upper.has(this.peek().value.toUpperCase())) {
      this.advance();
    }
  }

  /** Skip until we hit a full-stop that acts as a statement terminator. */
  private skipToFullStop(): void {
    while (this.peek().type !== TokenType.EOF) {
      const t = this.advance();
      if (t.type === TokenType.Punctuation && t.value === '.') break;
    }
  }

  private currentRange(): Range {
    return this.peek().range;
  }

  // -------------------------------------------------------------------------
  // Top-level parse
  // -------------------------------------------------------------------------

  public parse(): CompilationUnit {
    const start = this.currentRange();

    const unit: CompilationUnit = {
      type: NodeType.CompilationUnit,
      sourceFormat: this.sourceFormat,
      processOptions: this.processOptions,
      range: start,
    };

    while (this.peek().type !== TokenType.EOF) {
      const val = this.peek().value.toUpperCase();

      if (val === 'IDENTIFICATION' || val === 'ID') {
        unit.identificationDivision = this.parseIdentificationDivision();
      } else if (val === 'ENVIRONMENT') {
        this.skipUntil('DATA', 'PROCEDURE', 'IDENTIFICATION', 'ID');
      } else if (val === 'DATA') {
        unit.dataDivision = this.parseDataDivision();
      } else if (val === 'PROCEDURE') {
        unit.procedureDivision = this.parseProcedureDivision(unit);
      } else {
        this.advance();
      }
    }

    // Span the whole source
    const last = this.tokens[this.tokens.length - 1];
    if (last) unit.range = { start: start.start, end: last.range.end };

    return unit;
  }

  // -------------------------------------------------------------------------
  // IDENTIFICATION DIVISION
  // -------------------------------------------------------------------------

  private parseIdentificationDivision(): IdentificationDivisionNode {
    const startRange = this.currentRange();
    // Consume IDENTIFICATION DIVISION .
    this.skipToFullStop();

    const node: IdentificationDivisionNode = {
      type: NodeType.IdentificationDivision,
      range: startRange,
    };

    // Look for PROGRAM-ID . name .
    while (this.peek().type !== TokenType.EOF) {
      const upper = this.peek().value.toUpperCase();
      if (['ENVIRONMENT', 'DATA', 'PROCEDURE'].includes(upper)) break;

      if (upper === 'PROGRAM-ID') {
        this.advance(); // PROGRAM-ID
        // skip dot if present
        if (this.peek().type === TokenType.Punctuation && this.peek().value === '.') this.advance();
        const nameTok = this.peek();
        if (nameTok.type === TokenType.Identifier || nameTok.type === TokenType.Keyword) {
          node.programId = nameTok.value.toUpperCase();
        }
        this.skipToFullStop();
        continue;
      }

      this.advance();
    }

    return node;
  }

  // -------------------------------------------------------------------------
  // DATA DIVISION
  // -------------------------------------------------------------------------

  private parseDataDivision(): DataDivisionNode {
    const startRange = this.currentRange();
    // Consume DATA DIVISION .
    this.skipToFullStop();

    const node: DataDivisionNode = {
      type: NodeType.DataDivision,
      workingStorage: [],
      localStorage: [],
      fileSection: [],
      linkage: [],
      range: startRange,
    };

    while (this.peek().type !== TokenType.EOF) {
      const upper = this.peek().value.toUpperCase();

      if (upper === 'PROCEDURE') break;

      if (upper === 'WORKING-STORAGE') {
        this.skipToFullStop();
        node.workingStorage = this.parseDataSection('WORKING-STORAGE');
        continue;
      }
      if (upper === 'LOCAL-STORAGE') {
        this.skipToFullStop();
        node.localStorage = this.parseDataSection('LOCAL-STORAGE');
        continue;
      }
      if (upper === 'LINKAGE') {
        this.skipToFullStop();
        node.linkage = this.parseDataSection('LINKAGE');
        continue;
      }
      if (upper === 'FILE') {
        this.skipToFullStop();
        node.fileSection = this.parseDataSection('FILE');
        continue;
      }

      this.advance();
    }

    return node;
  }

  /**
   * Parse data items from a data section until the next section or division.
   */
  private parseDataSection(_sectionName: string): DataItemNode[] {
    const items: DataItemNode[] = [];
    const sectionKeywords = new Set(['WORKING-STORAGE', 'LOCAL-STORAGE', 'LINKAGE', 'FILE', 'PROCEDURE']);

    while (this.peek().type !== TokenType.EOF) {
      const t = this.peek();

      // A numeric literal at the start of a logical line is a level number
      if (t.type === TokenType.Literal && /^\d+$/.test(t.value)) {
        const item = this.parseDataItem();
        if (item) items.push(item);
        continue;
      }

      // Section / division boundary — stop
      if (t.type === TokenType.Keyword && sectionKeywords.has(t.value.toUpperCase())) break;
      if (t.type === TokenType.Identifier && sectionKeywords.has(t.value.toUpperCase())) break;

      this.advance();
    }

    return items;
  }

  private parseDataItem(): DataItemNode | null {
    const startRange = this.currentRange();
    const levelTok = this.advance(); // level number
    const level = parseInt(levelTok.value, 10);

    const nameTok = this.peek();
    if (nameTok.type === TokenType.EOF) return null;
    if (nameTok.type === TokenType.Punctuation && nameTok.value === '.') {
      // Level with no name (FILLER shorthand)
      this.skipToFullStop();
      return {
        type: NodeType.DataItem,
        level,
        name: 'FILLER',
        range: startRange,
      };
    }

    const name = nameTok.value.toUpperCase();
    this.advance(); // consume name

    // Collect remainder of item definition up to full stop
    let picClause: string | undefined;
    const itemTokens: string[] = [];

    while (this.peek().type !== TokenType.EOF) {
      const t = this.peek();
      if (t.type === TokenType.Punctuation && t.value === '.') {
        this.advance();
        break;
      }
      if (t.type === TokenType.Keyword && (t.value.toUpperCase() === 'PIC' || t.value.toUpperCase() === 'PICTURE')) {
        this.advance(); // PIC
        if (this.peek().value.toUpperCase() === 'IS') this.advance();
        // Consume all PIC clause tokens until we hit VALUE, another keyword, or full stop.
        // e.g. "X(20)" is lexed as Identifier("X"), Punctuation("("), Literal("20"), Punctuation(")")
        const picParts: string[] = [];
        while (this.peek().type !== TokenType.EOF) {
          const pt = this.peek();
          if (pt.type === TokenType.Punctuation && pt.value === '.') break;
          // Stop at VALUE, OCCURS, or any other data-division keyword that ends the PIC
          if (pt.type === TokenType.Keyword) {
            const up = pt.value.toUpperCase();
            if (['VALUE', 'VALUES', 'OCCURS', 'REDEFINES', 'RENAMES', 'SIGN', 'USAGE', 'JUSTIFIED', 'JUST', 'BLANK', 'SYNCHRONIZED', 'SYNC'].includes(up)) break;
          }
          picParts.push(pt.value);
          this.advance();
        }
        picClause = picParts.join('');
      } else {
        itemTokens.push(t.value);
        this.advance();
      }
    }

    return {
      type: NodeType.DataItem,
      level,
      name,
      picClause,
      range: startRange,
    };
  }

  // -------------------------------------------------------------------------
  // PROCEDURE DIVISION
  // -------------------------------------------------------------------------

  private parseProcedureDivision(unit: CompilationUnit): ProcedureDivisionNode {
    const startRange = this.currentRange();
    this.skipToFullStop(); // consume PROCEDURE DIVISION [USING ...].

    const node: ProcedureDivisionNode = {
      type: NodeType.ProcedureDivision,
      sections: [],
      paragraphs: [],
      range: startRange,
    };

    // Collect all data item names for reference tracking
    const dataNames = this.collectDataNames(unit);

    // Referenced names found in procedure statements
    const referencedNames = new Set<string>();

    // Parse paragraphs and sections
    while (this.peek().type !== TokenType.EOF) {
      const t = this.peek();

      // A new paragraph or section starts with Identifier/Keyword followed by
      // "SECTION" (then .) or just "." (paragraph)
      if ((t.type === TokenType.Identifier || t.type === TokenType.Keyword)
          && t.value.toUpperCase() !== 'END') {

        const nextUpper = this.peek(1).value.toUpperCase();

        if (nextUpper === 'SECTION') {
          const section = this.parseSection(referencedNames);
          node.sections.push(section);
          continue;
        }

        // Check if followed by . — paragraph header
        if (this.peek(1).type === TokenType.Punctuation && this.peek(1).value === '.') {
          const para = this.parseParagraph(referencedNames);
          node.paragraphs.push(para);
          continue;
        }
      }

      this.advance();
    }

    // Mark referenced data items
    this.markReferences(unit, referencedNames);

    // Filter out the data names we don't need anymore
    void dataNames;

    return node;
  }

  private collectDataNames(unit: CompilationUnit): Set<string> {
    const names = new Set<string>();
    if (unit.dataDivision) {
      const addItems = (items: DataItemNode[]): void => {
        for (const item of items) {
          if (item.name !== 'FILLER') names.add(item.name.toUpperCase());
        }
      };
      addItems(unit.dataDivision.workingStorage);
      addItems(unit.dataDivision.localStorage);
      addItems(unit.dataDivision.fileSection);
      addItems(unit.dataDivision.linkage);
    }
    return names;
  }

  private markReferences(unit: CompilationUnit, referenced: Set<string>): void {
    if (!unit.dataDivision) return;
    const markItems = (items: DataItemNode[]): void => {
      for (const item of items) {
        item.referenced = referenced.has(item.name.toUpperCase());
      }
    };
    markItems(unit.dataDivision.workingStorage);
    markItems(unit.dataDivision.localStorage);
  }

  private parseSection(referencedNames: Set<string>): SectionNode {
    const startRange = this.currentRange();
    const name = this.advance().value.toUpperCase(); // section name
    this.advance(); // SECTION
    this.skipToFullStop(); // .

    const paragraphs: ParagraphNode[] = [];

    while (this.peek().type !== TokenType.EOF) {
      const t = this.peek();
      // Next section or end of procedure division
      if (t.type === TokenType.Identifier || t.type === TokenType.Keyword) {
        if (this.peek(1).value.toUpperCase() === 'SECTION') break;
      }

      if ((t.type === TokenType.Identifier || t.type === TokenType.Keyword)
          && this.peek(1).type === TokenType.Punctuation && this.peek(1).value === '.') {
        paragraphs.push(this.parseParagraph(referencedNames));
        continue;
      }
      this.advance();
    }

    return {
      type: NodeType.Section,
      name,
      paragraphs,
      range: startRange,
    };
  }

  private parseParagraph(referencedNames: Set<string>): ParagraphNode {
    const startRange = this.currentRange();
    const name = this.advance().value.toUpperCase(); // paragraph name
    this.advance(); // consume the .

    const statements: AstNode[] = [];

    while (this.peek().type !== TokenType.EOF) {
      const t = this.peek();

      // Paragraph or section boundary: Identifier/Keyword followed by . or SECTION
      if ((t.type === TokenType.Identifier || t.type === TokenType.Keyword)
          && t.value.toUpperCase() !== 'END') {
        const next = this.peek(1);
        if ((next.type === TokenType.Punctuation && next.value === '.')
            || next.value.toUpperCase() === 'SECTION') {
          break;
        }
      }

      const stmt = this.parseStatement(referencedNames);
      if (stmt) statements.push(stmt);
    }

    const endRange = this.peek().range;

    return {
      type: NodeType.Paragraph,
      name,
      statements,
      range: { start: startRange.start, end: endRange.end },
    };
  }

  private parseStatement(referencedNames: Set<string>): AstNode | null {
    const t = this.peek();
    if (t.type === TokenType.EOF) return null;

    const upper = t.value.toUpperCase();

    // ALTER
    if (upper === 'ALTER') {
      const range = t.range;
      this.skipToFullStop();
      return { type: NodeType.AlterStatement, range } as AlterStatementNode;
    }

    // GO TO
    if (upper === 'GO') {
      const range = t.range;
      this.advance(); // GO
      if (this.matchValue('TO')) this.advance(); // TO
      const targets: string[] = [];
      let hasDepending = false;
      while (this.peek().type !== TokenType.EOF) {
        const pt = this.peek();
        if (pt.type === TokenType.Punctuation && pt.value === '.') { this.advance(); break; }
        if (pt.value.toUpperCase() === 'DEPENDING') { hasDepending = true; this.skipToFullStop(); break; }
        if (pt.type === TokenType.Identifier || pt.type === TokenType.Keyword) {
          targets.push(pt.value.toUpperCase());
        }
        this.advance();
      }
      return { type: NodeType.GoToStatement, range, targets, hasDepending } as GoToStatementNode;
    }

    // STOP RUN
    if (upper === 'STOP') {
      const range = t.range;
      this.advance();
      if (this.matchValue('RUN')) this.advance();
      return { type: NodeType.StopRunStatement, range } as StopRunStatementNode;
    }

    // EXEC SQL
    if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) {
      const range = t.range;
      const body = t.value;
      this.advance();
      return { type: NodeType.ExecSqlStatement, range, body } as ExecSqlStatementNode;
    }

    // General statement — record identifiers for reference tracking
    if (t.type === TokenType.Identifier) {
      referencedNames.add(t.value.toUpperCase());
    }
    this.advance();
    return null;
  }
}

// ---------------------------------------------------------------------------
// Convenience function
// ---------------------------------------------------------------------------

/**
 * Parse a preprocessed token stream into a CompilationUnit.
 */
export function parse(
  tokens: Token[],
  sourceFormat: SourceFormat,
  processOptions: string[],
): CompilationUnit {
  const parser = new Parser(tokens, sourceFormat, processOptions);
  return parser.parse();
}
