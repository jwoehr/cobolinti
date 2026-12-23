/**
 * Data Division parser.
 *
 * Entries have the shape
 *   level [name | FILLER] clause... .
 * where the clauses (PIC, USAGE, VALUE, OCCURS, REDEFINES, ...) can appear in
 * any order. File descriptions have the shape
 *   FD | SD file-name clause... .
 * followed by the record entries that belong to the file.
 */

import {
  DataDivisionNode,
  DataItemNode,
  FileDescriptionNode,
  NodeType,
  TokenType,
} from '../types.js';
import { Cursor } from './cursor.js';

const SECTION_NAMES = new Set([
  'WORKING-STORAGE', 'LOCAL-STORAGE', 'LINKAGE', 'FILE',
  'REPORT', 'SCREEN', 'COMMUNICATION',
]);

/** Usage names that may appear without the USAGE keyword. */
const INLINE_USAGE_NAMES = new Set([
  'COMP', 'COMP-1', 'COMP-2', 'COMP-3', 'COMP-4', 'COMP-5',
  'COMPUTATIONAL', 'COMPUTATIONAL-1', 'COMPUTATIONAL-2', 'COMPUTATIONAL-3',
  'COMPUTATIONAL-4', 'COMPUTATIONAL-5',
  'BINARY', 'PACKED-DECIMAL', 'FLOAT-SHORT', 'FLOAT-LONG',
  'DISPLAY', 'INDEX', 'POINTER', 'PROCEDURE-POINTER',
]);

/** Words that start a clause of a data entry. */
const CLAUSE_WORDS = new Set([
  'PIC', 'PICTURE', 'VALUE', 'VALUES', 'USAGE', 'OCCURS', 'REDEFINES',
  'RENAMES', 'SIGN', 'JUSTIFIED', 'JUST', 'BLANK', 'SYNCHRONIZED', 'SYNC',
  'GLOBAL', 'EXTERNAL',
]);

/** Words after the level number that mean the entry has no name (implicit FILLER). */
const NAMELESS_ENTRY_WORDS = new Set([
  'PIC', 'PICTURE', 'VALUE', 'VALUES', 'USAGE', 'OCCURS', 'REDEFINES',
  'RENAMES', 'GLOBAL', 'SIGN', 'BLANK', 'JUSTIFIED', 'JUST', 'SYNCHRONIZED', 'SYNC',
]);

function isClauseWord(up: string): boolean {
  return CLAUSE_WORDS.has(up) || INLINE_USAGE_NAMES.has(up);
}

export class DataParser {
  constructor(private readonly c: Cursor) {}

  private atDivisionStart(): boolean {
    const c = this.c;
    return c.matchAnyWord(['PROCEDURE', 'IDENTIFICATION', 'ID', 'ENVIRONMENT']) && c.matchWord('DIVISION', 1);
  }

  private atSectionStart(): boolean {
    return this.c.isWord() && SECTION_NAMES.has(this.c.up()) && this.c.matchWord('SECTION', 1);
  }

  parseDataDivision(): DataDivisionNode {
    const c = this.c;
    const startTok = c.advance(); // DATA
    c.acceptWord('DIVISION');
    if (!c.acceptFullStop()) c.addIssue(c.peek().range, 'Expected full stop after DATA DIVISION');

    const node: DataDivisionNode = {
      type: NodeType.DataDivision,
      workingStorage: [],
      localStorage: [],
      fileSection: [],
      linkage: [],
      fileDescriptions: [],
      range: c.rangeFrom(startTok),
    };

    while (!c.eof() && !this.atDivisionStart()) {
      if (this.atSectionStart()) {
        const name = c.advance().value.toUpperCase(); // section name
        c.advance(); // SECTION
        if (!c.acceptFullStop()) c.addIssue(c.peek().range, `Expected full stop after ${name} SECTION`);
        const items = this.parseSection(name, node);
        switch (name) {
          case 'WORKING-STORAGE': node.workingStorage.push(...items); break;
          case 'LOCAL-STORAGE': node.localStorage.push(...items); break;
          case 'LINKAGE': node.linkage.push(...items); break;
          case 'FILE': node.fileSection.push(...items); break;
          default: break; // REPORT, SCREEN and COMMUNICATION entries are not modelled
        }
        continue;
      }
      if (c.peek().type === TokenType.ExecSql || c.peek().type === TokenType.ExecCics) {
        this.recordSqlInclude(node, c.consumeExecBlock().text);
        c.acceptFullStop();
        continue;
      }
      // Anything outside a section is unexpected.
      const t = c.advance();
      c.addIssue(t.range, `Unexpected "${t.value}" in DATA DIVISION`);
    }

    const last = c.lastConsumed();
    if (last) node.range = { start: node.range.start, end: last.range.end };
    return node;
  }

  /** Remember the name of an EXEC SQL INCLUDE directive (e.g. SQLCA). */
  private recordSqlInclude(division: DataDivisionNode, text: string): void {
    const m = /^EXEC\s+SQL\s+INCLUDE\s+([\w-]+)/i.exec(text.trim());
    if (m) (division.sqlIncludes ??= []).push(m[1].toUpperCase());
  }

  private parseSection(name: string, division: DataDivisionNode): DataItemNode[] {
    const c = this.c;
    const items: DataItemNode[] = [];
    const modelled = name !== 'REPORT' && name !== 'SCREEN' && name !== 'COMMUNICATION';

    while (!c.eof() && !this.atSectionStart() && !this.atDivisionStart()) {
      const t = c.peek();

      if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) {
        this.recordSqlInclude(division, c.consumeExecBlock().text);
        c.acceptFullStop();
        continue;
      }

      if (!modelled) {
        c.advance();
        continue;
      }

      if (name === 'FILE' && c.matchAnyWord(['FD', 'SD'])) {
        division.fileDescriptions!.push(this.parseFileDescription());
        continue;
      }

      // A numeric literal at the start of an entry is a level number
      if (t.type === TokenType.Literal && /^\d+$/.test(t.value)) {
        const item = this.parseDataItem();
        if (item) items.push(item);
        continue;
      }

      const stray = c.advance();
      c.addIssue(stray.range, `Unexpected "${stray.value}" in ${name} SECTION`);
    }

    return items;
  }

  private parseFileDescription(): FileDescriptionNode {
    const c = this.c;
    const kindTok = c.advance(); // FD or SD
    let name = '';
    if (c.isWord()) name = c.advance().value.toUpperCase();
    // File clauses (BLOCK CONTAINS, RECORD CONTAINS, LABEL RECORDS, ...) end at the full stop.
    c.skipToFullStop();
    return {
      type: NodeType.FileDescription,
      kind: kindTok.value.toUpperCase() as 'FD' | 'SD',
      name,
      range: c.rangeFrom(kindTok),
    };
  }

  private parseDataItem(): DataItemNode | null {
    const c = this.c;
    const levelTok = c.advance(); // level number
    const level = parseInt(levelTok.value, 10);

    const nameTok = c.peek();
    if (nameTok.type === TokenType.EOF) return null;

    // A bare '.' or a clause word immediately after the level means no name (implicit FILLER).
    const isImplicitFiller = c.isFullStop() || (c.isWord() && NAMELESS_ENTRY_WORDS.has(c.up()));

    const name = isImplicitFiller ? 'FILLER' : nameTok.value.toUpperCase();
    if (!isImplicitFiller) c.advance();

    // Diagnostics anchor on the level number.
    const item: DataItemNode = {
      type: NodeType.DataItem,
      level,
      name,
      range: levelTok.range,
    };

    while (!c.eof()) {
      if (c.isFullStop()) {
        c.advance();
        break;
      }
      if (!c.isWord()) {
        c.advance();
        continue;
      }
      const up = c.up();

      if (up === 'REDEFINES') {
        c.advance();
        if (c.isWord()) item.redefines = c.advance().value.toUpperCase();
      } else if (up === 'RENAMES') {
        c.advance();
        if (c.isWord()) item.renames = c.advance().value.toUpperCase();
      } else if (up === 'OCCURS') {
        this.parseOccurs(item);
      } else if (up === 'PIC' || up === 'PICTURE') {
        item.picClause = this.parsePicture();
      } else if (up === 'USAGE') {
        c.advance();
        c.acceptWord('IS');
        const parts: string[] = [];
        while (!c.eof() && !c.isFullStop() && !(c.isWord() && CLAUSE_WORDS.has(c.up()))) {
          parts.push(c.advance().value.toUpperCase());
        }
        item.usageClause = parts.join(' ').trim();
      } else if (up === 'VALUE' || up === 'VALUES') {
        c.advance();
        c.acceptWord('IS', 'ARE');
        const parts: string[] = [];
        while (!c.eof() && !c.isFullStop() && !(c.isWord() && isClauseWord(c.up()))) {
          parts.push(c.advance().value.toUpperCase());
        }
        item.valueClause = parts.join(' ').trim();
      } else if (up === 'GLOBAL') {
        item.isGlobal = true;
        c.advance();
      } else if (up === 'SYNCHRONIZED' || up === 'SYNC') {
        item.isSynchronized = true;
        c.advance();
        c.acceptWord('LEFT', 'RIGHT');
      } else if (up === 'JUSTIFIED' || up === 'JUST') {
        item.isJustified = true;
        c.advance();
        c.acceptWord('RIGHT');
      } else if (up === 'BLANK') {
        c.advance();
        c.acceptWord('WHEN');
        c.acceptWord('ZERO', 'ZEROS', 'ZEROES');
        item.blankWhenZero = true;
      } else if (INLINE_USAGE_NAMES.has(up)) {
        // Usage without the USAGE keyword: COMP-3, BINARY, ...
        item.usageClause = up;
        c.advance();
      } else {
        c.advance(); // SIGN IS LEADING SEPARATE, THRU, EXTERNAL, and other clause words
      }
    }

    return item;
  }

  /** PIC [IS] string. The string ends at a clause word, a usage name or a full stop followed by a space. */
  private parsePicture(): string {
    const c = this.c;
    c.advance(); // PIC / PICTURE
    c.acceptWord('IS');
    const parts: string[] = [];
    while (!c.eof()) {
      // A full stop glued to the next token is part of the picture (9(3).99).
      if (c.isFullStop() && !c.adjacentToPrevious(1)) break;
      if (c.isWord() && isClauseWord(c.up())) break;
      parts.push(c.advance().value);
    }
    return parts.join('');
  }

  /** OCCURS n [TO m] [TIMES] [DEPENDING [ON] x] [ASCENDING|DESCENDING [KEY] [IS] k...] [INDEXED [BY] i...] */
  private parseOccurs(item: DataItemNode): void {
    const c = this.c;
    c.advance(); // OCCURS
    item.hasOccurs = true;
    while (!c.eof() && !c.isFullStop()) {
      if (c.isWord() && isClauseWord(c.up())) break;
      if (c.matchWord('DEPENDING')) {
        c.advance();
        c.acceptWord('ON');
        if (c.isWord()) item.dependingOn = c.advance().value.toUpperCase();
        continue;
      }
      if (c.matchWord('INDEXED')) {
        c.advance();
        c.acceptWord('BY');
        item.hasIndexedBy = true;
        continue;
      }
      c.advance();
    }
  }
}
