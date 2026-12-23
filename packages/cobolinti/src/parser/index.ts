/**
 * IBM i COBOL parser.
 *
 * A recursive-descent parser over the preprocessed token stream. It builds a
 * CompilationUnit AST that models:
 *   - the four divisions (environment and data entries included),
 *   - sections, paragraphs and sentences,
 *   - nested statements (IF, EVALUATE, PERFORM, conditional phrases),
 *   - expressions and conditions,
 *   - referenced data names.
 *
 * Error recovery never throws. Input the parser cannot model is consumed up to
 * the next statement boundary and recorded in CompilationUnit.parseIssues.
 *
 * Module layout:
 *   cursor.ts       token cursor, checkpoints, issues, references
 *   words.ts        verb, terminator and phrase word sets
 *   expressions.ts  arithmetic expressions and conditions
 *   procedure.ts    PROCEDURE DIVISION
 *   data.ts         DATA DIVISION
 *   environment.ts  ENVIRONMENT DIVISION
 */

import {
  CompilationUnit,
  DataItemNode,
  IdentificationDivisionNode,
  NodeType,
  SourceFormat,
  Token,
  TokenType,
} from '../types.js';
import { Cursor } from './cursor.js';
import { DataParser } from './data.js';
import { EnvironmentParser } from './environment.js';
import { ExpressionParser } from './expressions.js';
import { ProcedureParser } from './procedure.js';

/** Words that end an IDENTIFICATION DIVISION paragraph run. */
const DIVISION_STARTERS = ['ENVIRONMENT', 'DATA', 'PROCEDURE'];

export class Parser {
  private readonly cursor: Cursor;

  constructor(
    private readonly tokens: Token[],
    private readonly sourceFormat: SourceFormat,
    private readonly processOptions: string[],
  ) {
    this.cursor = new Cursor(tokens);
  }

  parse(): CompilationUnit {
    const c = this.cursor;
    const start = c.peek().range;

    const unit: CompilationUnit = {
      type: NodeType.CompilationUnit,
      sourceFormat: this.sourceFormat,
      processOptions: this.processOptions,
      tokens: this.tokens,
      range: start,
    };

    const environment = new EnvironmentParser(c);
    const data = new DataParser(c);
    const procedure = new ProcedureParser(c, new ExpressionParser(c));

    while (!c.eof()) {
      const atDivision = c.matchWord('DIVISION', 1);
      if (atDivision && c.matchAnyWord(['IDENTIFICATION', 'ID'])) {
        unit.identificationDivision = this.parseIdentificationDivision();
      } else if (atDivision && c.matchWord('ENVIRONMENT')) {
        unit.environmentDivision = environment.parseEnvironmentDivision();
      } else if (atDivision && c.matchWord('DATA')) {
        unit.dataDivision = data.parseDataDivision();
      } else if (atDivision && c.matchWord('PROCEDURE')) {
        unit.procedureDivision = procedure.parseProcedureDivision();
        this.markReferences(unit, c.referencedNames);
      } else {
        const t = c.advance();
        c.addIssue(t.range, `Unexpected "${t.value}" outside any division`);
      }
    }

    // Span the whole source
    const last = this.tokens[this.tokens.length - 1];
    if (last) unit.range = { start: start.start, end: last.range.end };
    unit.parseIssues = c.issues;
    return unit;
  }

  // -------------------------------------------------------------------------
  // IDENTIFICATION DIVISION
  // -------------------------------------------------------------------------

  private parseIdentificationDivision(): IdentificationDivisionNode {
    const c = this.cursor;
    const startTok = c.peek();
    c.advance(); // IDENTIFICATION
    c.advance(); // DIVISION
    if (!c.acceptFullStop()) c.addIssue(c.peek().range, 'Expected full stop after IDENTIFICATION DIVISION');

    const node: IdentificationDivisionNode = {
      type: NodeType.IdentificationDivision,
      range: startTok.range,
    };

    const atNextDivision = (): boolean =>
      c.matchWord('DIVISION', 1) && c.matchAnyWord([...DIVISION_STARTERS, 'IDENTIFICATION', 'ID']);

    while (!c.eof() && !atNextDivision()) {
      if (c.matchWord('PROGRAM-ID')) {
        c.advance();
        c.acceptFullStop();
        if (c.isWord()) node.programId = c.peek().value.toUpperCase();
        c.skipToFullStop();
        continue;
      }

      if (c.matchWord('AUTHOR')) {
        c.advance();
        c.acceptFullStop();
        // The author text runs to the full stop.
        const parts: string[] = [];
        while (!c.eof() && !c.isFullStop() && !atNextDivision()) {
          parts.push(c.advance().value);
        }
        c.acceptFullStop();
        node.author = parts.join(' ').trim() || undefined;
        continue;
      }

      // DATE-WRITTEN, INSTALLATION, REMARKS, ...: a header, then a body that ends at its full stop.
      const t = c.advance();
      if (t.type === TokenType.Punctuation && t.value === '.') continue;
    }

    return node;
  }

  // -------------------------------------------------------------------------
  // Reference marking
  // -------------------------------------------------------------------------

  private markReferences(unit: CompilationUnit, referenced: Set<string>): void {
    if (!unit.dataDivision) return;
    const markItems = (items: DataItemNode[]): void => {
      for (const item of items) {
        item.referenced = referenced.has(item.name.toUpperCase());
      }
      // A group is in use when any item subordinate to it (or a condition-name
      // beneath it) is referenced. Items are in declaration order, so walk
      // backwards and propagate each referenced item up to its parent.
      const isGroupLevel = (level: number): boolean => level >= 1 && level <= 49;
      for (let i = items.length - 1; i >= 0; i--) {
        if (!items[i].referenced) continue;
        const level = items[i].level;
        if (!isGroupLevel(level) && level !== 88) continue;
        let childLevel = level;
        for (let j = i - 1; j >= 0 && childLevel > 1; j--) {
          const l = items[j].level;
          if (isGroupLevel(l) && l < childLevel) {
            items[j].referenced = true;
            childLevel = l;
          }
        }
      }
    };
    markItems(unit.dataDivision.workingStorage);
    markItems(unit.dataDivision.localStorage);
  }
}

/**
 * Parse a preprocessed token stream into a CompilationUnit.
 */
export function parse(
  tokens: Token[],
  sourceFormat: SourceFormat,
  processOptions: string[],
): CompilationUnit {
  return new Parser(tokens, sourceFormat, processOptions).parse();
}
