/**
 * Environment Division parser.
 *
 * Models CONFIGURATION SECTION (only DECIMAL-POINT IS COMMA is recorded) and
 * the FILE-CONTROL SELECT entries of INPUT-OUTPUT SECTION. Every other entry
 * is consumed up to its full stop, so a division never needs a keyword scan.
 */

import {
  EnvironmentDivisionNode,
  FileControlEntryNode,
  NodeType,
} from '../types.js';
import { Cursor } from './cursor.js';

/** Paragraphs whose body ends at one full stop. */
const SIMPLE_PARAGRAPHS = new Set([
  'SOURCE-COMPUTER', 'OBJECT-COMPUTER', 'SPECIAL-NAMES', 'REPOSITORY',
]);

/** Words that end a SELECT clause value. */
const SELECT_CLAUSE_WORDS = new Set([
  'ASSIGN', 'ORGANIZATION', 'ORGANISATION', 'ACCESS', 'RECORD', 'FILE', 'RESERVE',
  'ALTERNATE', 'LOCK', 'SHARING', 'PADDING', 'RELATIVE',
]);

export class EnvironmentParser {
  constructor(private readonly c: Cursor) {}

  private atDivisionStart(): boolean {
    const c = this.c;
    return c.matchAnyWord(['DATA', 'PROCEDURE', 'IDENTIFICATION', 'ID']) && c.matchWord('DIVISION', 1);
  }

  parseEnvironmentDivision(): EnvironmentDivisionNode {
    const c = this.c;
    const startTok = c.advance(); // ENVIRONMENT
    c.acceptWord('DIVISION');
    if (!c.acceptFullStop()) c.addIssue(c.peek().range, 'Expected full stop after ENVIRONMENT DIVISION');

    const node: EnvironmentDivisionNode = {
      type: NodeType.EnvironmentDivision,
      decimalPointIsComma: false,
      fileControl: [],
      range: c.rangeFrom(startTok),
    };

    while (!c.eof() && !this.atDivisionStart()) {
      if (c.isWord() && c.matchWord('SECTION', 1)
        && c.matchAnyWord(['CONFIGURATION', 'INPUT-OUTPUT'])) {
        c.advance();
        c.advance();
        if (!c.acceptFullStop()) c.addIssue(c.peek().range, 'Expected full stop after SECTION header');
        continue;
      }

      if (c.isWord() && c.isFullStop(1) && SIMPLE_PARAGRAPHS.has(c.up())) {
        const isSpecialNames = c.up() === 'SPECIAL-NAMES';
        c.advance();
        c.advance();
        // The paragraph body runs to one full stop.
        while (!c.eof() && !c.isFullStop() && !this.atDivisionStart()) {
          if (isSpecialNames && c.matchWord('DECIMAL-POINT')) {
            c.advance();
            c.acceptWord('IS');
            if (c.matchWord('COMMA')) node.decimalPointIsComma = true;
            continue;
          }
          c.advance();
        }
        c.acceptFullStop();
        continue;
      }

      if (c.matchWord('FILE-CONTROL') && c.isFullStop(1)) {
        c.advance();
        c.advance();
        while (c.matchWord('SELECT')) node.fileControl.push(this.parseSelect());
        continue;
      }

      if (c.matchWord('I-O-CONTROL') && c.isFullStop(1)) {
        c.advance();
        c.advance();
        // Each entry ends with a full stop; the last entry ends at the next division.
        while (!c.eof() && !this.atDivisionStart()) c.skipToFullStop();
        continue;
      }

      // Unknown entry: consume it through its full stop.
      const t = c.peek();
      c.addIssue(t.range, `Unexpected "${t.value}" in ENVIRONMENT DIVISION`);
      c.skipToFullStop();
    }

    const last = c.lastConsumed();
    if (last) node.range = { start: node.range.start, end: last.range.end };
    return node;
  }

  /** SELECT [OPTIONAL] name clause... . */
  private parseSelect(): FileControlEntryNode {
    const c = this.c;
    const startTok = c.advance(); // SELECT
    c.acceptWord('OPTIONAL');
    const name = c.isWord() ? c.advance().value.toUpperCase() : '';

    const entry: FileControlEntryNode = { type: NodeType.FileControlEntry, name, range: startTok.range };

    const valueAfter = (skip: string[]): string => {
      for (const w of skip) c.acceptWord(w);
      const parts: string[] = [];
      while (!c.eof() && !c.isFullStop() && !(c.isWord() && SELECT_CLAUSE_WORDS.has(c.up()))) {
        parts.push(c.advance().value.toUpperCase());
      }
      return parts.join(' ');
    };

    while (!c.eof() && !c.isFullStop()) {
      if (c.matchWord('ASSIGN')) {
        c.advance();
        entry.assignTo = valueAfter(['TO']);
      } else if (c.matchAnyWord(['ORGANIZATION', 'ORGANISATION'])) {
        c.advance();
        entry.organization = valueAfter(['IS']);
      } else if (c.matchWord('ACCESS')) {
        c.advance();
        entry.accessMode = valueAfter(['MODE', 'IS']);
      } else if (c.matchWord('RECORD') && c.matchWord('KEY', 1)) {
        c.advance();
        c.advance();
        entry.recordKey = valueAfter(['IS']);
      } else if (c.matchWord('FILE') && c.matchWord('STATUS', 1)) {
        c.advance();
        c.advance();
        entry.fileStatus = valueAfter(['IS']);
      } else {
        c.advance();
      }
    }
    c.acceptFullStop();
    entry.range = c.rangeFrom(startTok);
    return entry;
  }
}
