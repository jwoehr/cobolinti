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
  GobackStatementNode,
  ExamineStatementNode,
  EvaluateStatementNode,
  CallStatementNode,
  PerformStatementNode,
  GenericStatementNode,
  ExecSqlStatementNode,
  OpenStatementNode,
  CloseStatementNode,
  AstNode,
  Range,
} from './types.js';

// ---------------------------------------------------------------------------
// Statement verbs that can appear as a single word followed by '.' but are
// NOT paragraph headers. These are COBOL statement keywords that may legally
// end with just a full stop (e.g. CONTINUE., GOBACK., EXIT., STOP RUN. etc.).
// Excluding these from the paragraph-boundary heuristic prevents false splits.
// ---------------------------------------------------------------------------
const STATEMENT_VERBS = new Set([
  'ACCEPT', 'ADD', 'ALTER', 'CALL', 'CANCEL', 'CLOSE', 'COMMIT', 'COMPUTE',
  'CONTINUE', 'DELETE', 'DISPLAY', 'DIVIDE', 'EVALUATE', 'EXAMINE',
  'EXEC', 'EXIT', 'GO', 'GOBACK', 'IF', 'INITIALIZE', 'INSPECT',
  'JSON', 'MERGE', 'MOVE', 'MULTIPLY', 'NEXT', 'OPEN', 'PERFORM', 'READ', 'RELEASE',
  'RETURN', 'REWRITE', 'ROLLBACK', 'SEARCH', 'SET', 'SORT', 'START',
  'STOP', 'STRING', 'SUBTRACT', 'UNSTRING', 'WRITE',
  'XML',
]);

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
      tokens: this.tokens,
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

    // Look for PROGRAM-ID and AUTHOR paragraphs.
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

      if (upper === 'AUTHOR') {
        this.advance(); // AUTHOR
        // skip dot if present
        if (this.peek().type === TokenType.Punctuation && this.peek().value === '.') this.advance();
        // Collect all tokens until full stop as the author text
        const parts: string[] = [];
        while (this.peek().type !== TokenType.EOF) {
          const t = this.peek();
          if (t.type === TokenType.Punctuation && t.value === '.') { this.advance(); break; }
          if (['ENVIRONMENT', 'DATA', 'PROCEDURE', 'DATE-WRITTEN', 'DATE-COMPILED',
               'INSTALLATION', 'REMARKS', 'SECURITY', 'PROGRAM-ID'].includes(t.value.toUpperCase())) break;
          parts.push(t.value);
          this.advance();
        }
        node.author = parts.join(' ').trim() || undefined;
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

    // Data-division keywords that signal an implicit FILLER (no explicit name).
    // e.g.  03 PIC X(10) VALUE 'hello'.
    const DATA_ITEM_KEYWORDS = new Set([
      'PIC', 'PICTURE', 'VALUE', 'VALUES', 'USAGE', 'OCCURS',
      'REDEFINES', 'RENAMES', 'GLOBAL', 'SIGN', 'BLANK', 'JUSTIFIED',
      'JUST', 'SYNCHRONIZED', 'SYNC',
    ]);

    // Determine whether this item has an explicit name or is an implicit FILLER.
    // A bare '.' or a data-division keyword immediately after the level means no name.
    const isImplicitFiller =
      (nameTok.type === TokenType.Punctuation && nameTok.value === '.') ||
      (nameTok.type === TokenType.Keyword && DATA_ITEM_KEYWORDS.has(nameTok.value.toUpperCase()));

    const name = isImplicitFiller ? 'FILLER' : nameTok.value.toUpperCase();
    if (!isImplicitFiller) this.advance(); // consume name token only when it is a name

    // Collect remainder of item definition up to full stop
    let picClause: string | undefined;
    let usageClause: string | undefined;
    let redefines: string | undefined;
    let hasOccurs = false;
    let hasIndexedBy = false;
    let isGlobal = false;
    let valueClause: string | undefined;
    const itemTokens: string[] = [];

    while (this.peek().type !== TokenType.EOF) {
      const t = this.peek();
      if (t.type === TokenType.Punctuation && t.value === '.') {
        this.advance();
        break;
      }
      const tup = t.value.toUpperCase();
      // REDEFINES <name>
      if ((t.type === TokenType.Keyword || t.type === TokenType.Identifier) && tup === 'REDEFINES') {
        this.advance(); // REDEFINES
        const nameTok = this.peek();
        if (nameTok.type === TokenType.Identifier || nameTok.type === TokenType.Keyword) {
          redefines = nameTok.value.toUpperCase();
          this.advance();
        }
        continue;
      }
      // OCCURS — detect and scan for INDEXED BY
      // Note: OCCURS is not in the KEYWORDS set, so it arrives as Identifier.
      if ((t.type === TokenType.Keyword || t.type === TokenType.Identifier) && tup === 'OCCURS') {
        hasOccurs = true;
        this.advance(); // OCCURS
        // Scan OCCURS clause until full stop or next data-division keyword
        while (this.peek().type !== TokenType.EOF) {
          const ot = this.peek();
          if (ot.type === TokenType.Punctuation && ot.value === '.') break;
          const otu = ot.value.toUpperCase();
          if (['PIC', 'PICTURE', 'VALUE', 'VALUES', 'USAGE', 'REDEFINES', 'SIGN'].includes(otu)) break;
          if (otu === 'INDEXED') {
            this.advance(); // INDEXED
            if (this.peek().value.toUpperCase() === 'BY') this.advance(); // BY
            hasIndexedBy = true;
            // consume the index name(s)
            while (this.peek().type !== TokenType.EOF) {
              const it = this.peek();
              if (it.type === TokenType.Punctuation && it.value === '.') break;
              const itu = it.value.toUpperCase();
              if (['PIC', 'PICTURE', 'VALUE', 'VALUES', 'USAGE', 'REDEFINES', 'SIGN'].includes(itu)) break;
              void itu; // index names are not tracked here
              this.advance();
            }
            break;
          }
          this.advance();
        }
        continue;
      }
      if (t.type === TokenType.Keyword && (tup === 'PIC' || tup === 'PICTURE')) {
        this.advance(); // PIC
        if (this.peek().value.toUpperCase() === 'IS') this.advance();
        // Consume all PIC clause tokens until we hit VALUE, another keyword, or full stop.
        // e.g. "X(20)" is lexed as Identifier("X"), Punctuation("("), Literal("20"), Punctuation(")")
        const picParts: string[] = [];
        // Inline usage names that may appear after the PIC string without the USAGE keyword.
        // These may be Identifier tokens (hyphen-containing) or Keyword tokens.
        const INLINE_USAGE_NAMES = new Set([
          'COMP', 'COMP-1', 'COMP-2', 'COMP-3', 'COMP-4', 'COMP-5',
          'BINARY', 'PACKED-DECIMAL', 'FLOAT-SHORT', 'FLOAT-LONG',
          'DISPLAY', 'INDEX', 'POINTER', 'PROCEDURE-POINTER',
        ]);
        while (this.peek().type !== TokenType.EOF) {
          const pt = this.peek();
          if (pt.type === TokenType.Punctuation && pt.value === '.') break;
          // Stop at VALUE, OCCURS, or any other data-division keyword that ends the PIC
          if (pt.type === TokenType.Keyword) {
            const up = pt.value.toUpperCase();
            if (['VALUE', 'VALUES', 'OCCURS', 'REDEFINES', 'RENAMES', 'SIGN', 'USAGE', 'JUSTIFIED', 'JUST', 'BLANK', 'SYNCHRONIZED', 'SYNC'].includes(up)) break;
            if (INLINE_USAGE_NAMES.has(up)) break;
          }
          // Stop at identifier-form usage names (e.g. COMP-3, PACKED-DECIMAL) or GLOBAL
          if (pt.type === TokenType.Identifier) {
            const idu = pt.value.toUpperCase();
            if (INLINE_USAGE_NAMES.has(idu) || idu === 'GLOBAL') break;
          }
          picParts.push(pt.value);
          this.advance();
        }
        picClause = picParts.join('');
      } else if (t.type === TokenType.Keyword && tup === 'USAGE') {
        this.advance(); // USAGE
        if (this.peek().value.toUpperCase() === 'IS') this.advance();
        // Collect the usage type tokens (may be two words, e.g. BINARY LONG, COMP-3, etc.)
        const usageParts: string[] = [];
        while (this.peek().type !== TokenType.EOF) {
          const pt = this.peek();
          if (pt.type === TokenType.Punctuation && pt.value === '.') break;
          if (pt.type === TokenType.Keyword) {
            const up = pt.value.toUpperCase();
            if (['PIC', 'PICTURE', 'VALUE', 'VALUES', 'OCCURS', 'REDEFINES', 'SIGN', 'JUSTIFIED', 'JUST', 'BLANK', 'SYNCHRONIZED', 'SYNC'].includes(up)) break;
          }
          usageParts.push(pt.value.toUpperCase());
          this.advance();
        }
        usageClause = usageParts.join(' ').trim();
      } else if (t.type === TokenType.Keyword && (tup === 'VALUE' || tup === 'VALUES')) {
        this.advance(); // VALUE / VALUES
        if (this.peek().value.toUpperCase() === 'IS' || this.peek().value.toUpperCase() === 'ARE') this.advance();
        // Collect value tokens until full stop or next data-division keyword
        const valueParts: string[] = [];
        const VALUE_STOPS = new Set(['PIC', 'PICTURE', 'USAGE', 'OCCURS', 'REDEFINES', 'SIGN',
          'JUSTIFIED', 'JUST', 'BLANK', 'SYNCHRONIZED', 'SYNC', 'GLOBAL']);
        while (this.peek().type !== TokenType.EOF) {
          const pt = this.peek();
          if (pt.type === TokenType.Punctuation && pt.value === '.') break;
          const ptu = pt.value.toUpperCase();
          if (pt.type === TokenType.Keyword && VALUE_STOPS.has(ptu)) break;
          if (pt.type === TokenType.Identifier && VALUE_STOPS.has(ptu)) break;
          valueParts.push(ptu);
          this.advance();
        }
        valueClause = valueParts.join(' ').trim();
      } else if ((t.type === TokenType.Keyword || t.type === TokenType.Identifier) && tup === 'GLOBAL') {
        isGlobal = true;
        this.advance();
      } else {
        // Detect inline COMP / BINARY / COMP-3 etc. without the USAGE keyword.
        // These may be Keyword tokens (single-word forms like BINARY, DISPLAY, INDEX)
        // or Identifier tokens (hyphen-containing forms like COMP-3, PACKED-DECIMAL).
        const INLINE_USAGE_NAMES_ARR = [
          'COMP', 'COMP-1', 'COMP-2', 'COMP-3', 'COMP-4', 'COMP-5',
          'BINARY', 'PACKED-DECIMAL', 'FLOAT-SHORT', 'FLOAT-LONG',
          'DISPLAY', 'INDEX', 'POINTER', 'PROCEDURE-POINTER',
        ];
        if (t.type === TokenType.Keyword || t.type === TokenType.Identifier) {
          if (INLINE_USAGE_NAMES_ARR.includes(tup)) {
            usageClause = tup;
          }
        }
        itemTokens.push(t.value);
        this.advance();
      }
    }

    return {
      type: NodeType.DataItem,
      level,
      name,
      picClause,
      usageClause,
      redefines,
      hasOccurs: hasOccurs || undefined,
      hasIndexedBy: hasIndexedBy || undefined,
      isGlobal: isGlobal || undefined,
      valueClause,
      range: startRange,
    };
  }

  // -------------------------------------------------------------------------
  // PROCEDURE DIVISION
  // -------------------------------------------------------------------------

  private parseProcedureDivision(unit: CompilationUnit): ProcedureDivisionNode {
    const startRange = this.currentRange();

    // Scan the PROCEDURE DIVISION header for a USING phrase before consuming it.
    let hasUsingPhrase = false;
    let scanPos = this.pos;
    while (scanPos < this.tokens.length) {
      const st = this.tokens[scanPos];
      if (st.type === TokenType.Punctuation && st.value === '.') break;
      if (st.type === TokenType.EOF) break;
      if (st.value.toUpperCase() === 'USING') { hasUsingPhrase = true; break; }
      scanPos++;
    }

    this.skipToFullStop(); // consume PROCEDURE DIVISION [USING ...].

    const node: ProcedureDivisionNode = {
      type: NodeType.ProcedureDivision,
      sections: [],
      paragraphs: [],
      hasUsingPhrase: hasUsingPhrase || undefined,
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
      // "SECTION" (then .) or just "." (paragraph).
      // Statement verbs (CONTINUE, GOBACK, etc.) followed by '.' are statements,
      // not paragraph headers — exclude them from this heuristic.
      if ((t.type === TokenType.Identifier || t.type === TokenType.Keyword)
          && t.value.toUpperCase() !== 'END'
          && !STATEMENT_VERBS.has(t.value.toUpperCase())) {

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

      // Not a paragraph/section header — parse it as a statement so that
      // any identifier operands (e.g. in DISPLAY, JSON PARSE, MOVE, etc.)
      // are added to referencedNames even when no named paragraphs exist.
      this.parseStatement(referencedNames);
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
          && !STATEMENT_VERBS.has(t.value.toUpperCase())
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

      // Paragraph or section boundary: Identifier/Keyword followed by '.' or SECTION.
      // Guard against statement verbs that can legally end with just '.'. Those are
      // consumed as statements, not treated as paragraph headers.
      if ((t.type === TokenType.Identifier || t.type === TokenType.Keyword)
          && t.value.toUpperCase() !== 'END'
          && !STATEMENT_VERBS.has(t.value.toUpperCase())) {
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

    // EXAMINE (obsolete verb — flag but consume cleanly)
    if (upper === 'EXAMINE') {
      const range = t.range;
      this.skipToFullStop();
      return { type: NodeType.ExamineStatement, range } as ExamineStatementNode;
    }

    // EVALUATE — scan for WHEN OTHER before consuming
    if (upper === 'EVALUATE') {
      const range = t.range;
      let hasWhenOther = false;
      // Peek ahead without advancing: scan for WHEN immediately followed by OTHER/OTHERS
      // until END-EVALUATE or full stop.
      let si = this.pos + 1;
      while (si < this.tokens.length) {
        const st = this.tokens[si];
        if (st.type === TokenType.EOF) break;
        if (st.type === TokenType.Punctuation && st.value === '.') break;
        const sv = st.value.toUpperCase();
        if (sv === 'END-EVALUATE') break;
        if (sv === 'WHEN') {
          const nextSt = si + 1 < this.tokens.length ? this.tokens[si + 1] : null;
          if (nextSt) {
            const nv = nextSt.value.toUpperCase();
            if (nv === 'OTHER' || nv === 'OTHERS') {
              hasWhenOther = true;
              break;
            }
          }
        }
        si++;
      }
      this.skipToFullStop();
      return { type: NodeType.EvaluateStatement, range, hasWhenOther } as EvaluateStatementNode;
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

    // GOBACK
    if (upper === 'GOBACK') {
      const range = t.range;
      this.advance();
      return { type: NodeType.GobackStatement, range } as GobackStatementNode;
    }

    // CALL
    if (upper === 'CALL') {
      const range = t.range;
      this.advance(); // CALL
      // Track all identifiers in operands for reference detection
      let target = '';
      let isStatic = false;
      const pt = this.peek();
      if (pt.type === TokenType.Literal) {
        // String literal → static call. Strip surrounding quotes.
        target = pt.value.replace(/^['"]|['"]$/g, '');
        isStatic = true;
        this.advance();
      } else if (pt.type === TokenType.Identifier || pt.type === TokenType.Keyword) {
        target = pt.value.toUpperCase();
        referencedNames.add(target);
        isStatic = false;
        this.advance();
      }
      this.skipToFullStop();
      return { type: NodeType.CallStatement, range, target, isStatic } as CallStatementNode;
    }

    // PERFORM
    if (upper === 'PERFORM') {
      const range = t.range;
      this.advance(); // PERFORM
      let target: string | undefined;
      let hasThru = false;
      // Collect identifiers, tracking THRU/THROUGH
      while (this.peek().type !== TokenType.EOF) {
        const pt = this.peek();
        if (pt.type === TokenType.Punctuation && pt.value === '.') { this.advance(); break; }
        const ptu = pt.value.toUpperCase();
        if (ptu === 'THRU' || ptu === 'THROUGH') { hasThru = true; }
        // Record referenced identifiers
        if (pt.type === TokenType.Identifier) {
          referencedNames.add(ptu);
          if (!target) target = ptu;
        }
        this.advance();
      }
      return { type: NodeType.PerformStatement, range, target, hasThru } as PerformStatementNode;
    }

    // OPEN — collect mode keywords and file names
    if (upper === 'OPEN') {
      const range = t.range;
      this.advance(); // OPEN
      const fileNames: string[] = [];
      const openModes = new Set(['INPUT', 'OUTPUT', 'I-O', 'EXTEND']);
      while (this.peek().type !== TokenType.EOF) {
        const pt = this.peek();
        if (pt.type === TokenType.Punctuation && pt.value === '.') { this.advance(); break; }
        const ptu = pt.value.toUpperCase();
        // Skip mode keywords
        if (!openModes.has(ptu) && (pt.type === TokenType.Identifier || pt.type === TokenType.Keyword)) {
          fileNames.push(ptu);
          referencedNames.add(ptu);
        }
        this.advance();
      }
      return { type: NodeType.OpenStatement, range, fileNames } as OpenStatementNode;
    }

    // CLOSE — collect file names
    if (upper === 'CLOSE') {
      const range = t.range;
      this.advance(); // CLOSE
      const fileNames: string[] = [];
      while (this.peek().type !== TokenType.EOF) {
        const pt = this.peek();
        if (pt.type === TokenType.Punctuation && pt.value === '.') { this.advance(); break; }
        if (pt.type === TokenType.Identifier || pt.type === TokenType.Keyword) {
          const ptu = pt.value.toUpperCase();
          // Skip WITH/LOCK/NO/REWIND — not file names
          if (!['WITH', 'LOCK', 'NO', 'REWIND', 'REEL', 'UNIT', 'FOR', 'REMOVAL'].includes(ptu)) {
            fileNames.push(ptu);
            referencedNames.add(ptu);
          }
        }
        this.advance();
      }
      return { type: NodeType.CloseStatement, range, fileNames } as CloseStatementNode;
    }

    // EXEC SQL / EXEC CICS
    if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) {
      const range = t.range;
      const body = t.value;
      this.advance();
      return { type: NodeType.ExecSqlStatement, range, body } as ExecSqlStatementNode;
    }

    // Generic statement — only emit a node when the current token is a word
    // (keyword or identifier) that starts a statement. Punctuation tokens
    // (e.g. a stray '.') are skipped without creating a node.
    if (t.type !== TokenType.Identifier && t.type !== TokenType.Keyword) {
      this.advance();
      return null;
    }
    const verb = upper;
    referencedNames.add(upper);
    // Detect CORRESPONDING / CORR immediately after MOVE, ADD, SUBTRACT
    let hasCorresponding = false;
    if (verb === 'MOVE' || verb === 'ADD' || verb === 'SUBTRACT') {
      const nextTok = this.peek(1);
      const nextUp = nextTok.value.toUpperCase();
      if (nextUp === 'CORRESPONDING' || nextUp === 'CORR') {
        hasCorresponding = true;
      }
    }
    // Consume tokens until full stop, collecting identifiers.
    // For COMPUTE: also detect ON SIZE ERROR.
    // For IF: capture condition text for abbreviated-condition detection.
    let hasOnSizeError: boolean | undefined;
    let conditionText: string | undefined;
    if (verb === 'COMPUTE') hasOnSizeError = false;
    if (verb === 'IF') {
      // Capture all tokens up to THEN or a statement verb or full stop as the condition.
      const condParts: string[] = [];
      this.advance(); // consume IF
      while (this.peek().type !== TokenType.EOF) {
        const pt = this.peek();
        if (pt.type === TokenType.Punctuation && pt.value === '.') break;
        const ptu = pt.value.toUpperCase();
        if (ptu === 'THEN') { this.advance(); break; }
        // Stop collecting condition text when we hit a statement verb (nested IF body starts)
        if (STATEMENT_VERBS.has(ptu) && condParts.length > 0) break;
        if (pt.type === TokenType.Identifier) referencedNames.add(ptu);
        condParts.push(ptu);
        this.advance();
      }
      conditionText = condParts.join(' ');
      // Consume remainder of IF statement body until full stop
      while (this.peek().type !== TokenType.EOF) {
        const pt = this.peek();
        if (pt.type === TokenType.Punctuation && pt.value === '.') { this.advance(); break; }
        if (pt.type === TokenType.Identifier) referencedNames.add(pt.value.toUpperCase());
        this.advance();
      }
      return { type: NodeType.GenericStatement, range: t.range, verb, hasCorresponding, conditionText } as GenericStatementNode;
    }
    this.advance();
    while (this.peek().type !== TokenType.EOF) {
      const pt = this.peek();
      if (pt.type === TokenType.Punctuation && pt.value === '.') { this.advance(); break; }
      const ptu = pt.value.toUpperCase();
      if (pt.type === TokenType.Identifier) referencedNames.add(ptu);
      // COMPUTE: detect ON SIZE ERROR sequence
      if (verb === 'COMPUTE' && ptu === 'ON') {
        const next1 = this.peek(1).value.toUpperCase();
        const next2 = this.peek(2).value.toUpperCase();
        if (next1 === 'SIZE' && next2 === 'ERROR') {
          hasOnSizeError = true;
        }
      }
      // COMPUTE: also accept SIZE ERROR without ON (some styles omit ON)
      if (verb === 'COMPUTE' && ptu === 'SIZE') {
        if (this.peek(1).value.toUpperCase() === 'ERROR') {
          hasOnSizeError = true;
        }
      }
      this.advance();
    }
    return { type: NodeType.GenericStatement, range: t.range, verb, hasCorresponding, hasOnSizeError, conditionText } as GenericStatementNode;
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
