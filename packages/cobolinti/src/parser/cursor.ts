/**
 * Token cursor shared by the recursive-descent parsers.
 *
 * The cursor owns the filtered token list, the position, checkpoints for
 * backtracking, the set of referenced names and the list of parse issues.
 * No cursor method throws: a failed expectation records a parse issue and
 * lets the caller continue.
 */

import { ParseIssue, Range, Token, TokenType } from '../types.js';

/** Token types the parser never needs to see. */
const NOISE_TYPES = new Set<TokenType>([
  TokenType.SequenceNumber,
  TokenType.IndicatorArea,
  TokenType.Comment,
  TokenType.Continuation,
  TokenType.OverflowText,
  TokenType.ProcessStatement,
  TokenType.FreeFormatToggle,
  TokenType.CopyStatement,
]);

function isAdjacent(a: Token, b: Token): boolean {
  return a.range.end.line === b.range.start.line && a.range.end.column === b.range.start.column;
}

/**
 * Prepare the token list for parsing:
 *  - drop noise tokens (COPY directives are recorded by the preprocessor),
 *  - drop the separator comma and semicolon, which COBOL treats as a space
 *    when followed by a space (a comma glued to the next token belongs to a
 *    picture string or a decimal-comma literal),
 *  - split a trailing full stop off an EXEC block token, because the lexer
 *    folds the whole source line into one token.
 */
function prepareTokens(raw: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < raw.length; i++) {
    const t = raw[i];
    if (NOISE_TYPES.has(t.type)) continue;

    if (t.type === TokenType.Punctuation && (t.value === ',' || t.value === ';')) {
      const next = raw[i + 1];
      if (!next || !isAdjacent(t, next)) continue;
    }

    if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) {
      const m = /^(.*END-EXEC)\s*\.\s*$/i.exec(t.value);
      if (m) {
        const dotColumn = t.range.end.column;
        out.push({ ...t, value: m[1] });
        out.push({
          type: TokenType.Punctuation,
          value: '.',
          range: {
            start: { line: t.range.end.line, column: Math.max(0, dotColumn - 1) },
            end: { line: t.range.end.line, column: dotColumn },
          },
        });
        continue;
      }
    }

    out.push(t);
  }
  if (out.length === 0 || out[out.length - 1].type !== TokenType.EOF) {
    const last = out[out.length - 1];
    const pos = last ? last.range.end : { line: 0, column: 0 };
    out.push({ type: TokenType.EOF, value: '', range: { start: pos, end: pos } });
  }
  return out;
}

export class Cursor {
  readonly tokens: Token[];
  pos = 0;
  /** Uppercased names found in procedure division operands. */
  readonly referencedNames = new Set<string>();
  readonly issues: ParseIssue[] = [];

  constructor(rawTokens: Token[]) {
    this.tokens = prepareTokens(rawTokens);
  }

  // -------------------------------------------------------------------------
  // Position and checkpoints
  // -------------------------------------------------------------------------

  peek(offset = 0): Token {
    const idx = this.pos + offset;
    return idx < this.tokens.length ? this.tokens[idx] : this.tokens[this.tokens.length - 1];
  }

  advance(): Token {
    const t = this.peek();
    if (t.type !== TokenType.EOF) this.pos++;
    return t;
  }

  /** Save the position so that a failed attempt can be undone with reset(). */
  mark(): number {
    return this.pos;
  }

  reset(mark: number): void {
    this.pos = mark;
  }

  eof(offset = 0): boolean {
    return this.peek(offset).type === TokenType.EOF;
  }

  /** The last token that advance() consumed. */
  lastConsumed(): Token | undefined {
    return this.pos > 0 ? this.tokens[this.pos - 1] : undefined;
  }

  /** The range from a start token to the end of the last consumed token. */
  rangeFrom(start: Token): Range {
    const last = this.lastConsumed();
    return { start: start.range.start, end: last ? last.range.end : start.range.end };
  }

  // -------------------------------------------------------------------------
  // Word helpers. Keywords and identifiers are treated alike: the lexer's
  // KEYWORDS set is advisory, the parser decides by context.
  // -------------------------------------------------------------------------

  /** Uppercased value of the token at the offset. */
  up(offset = 0): string {
    return this.peek(offset).value.toUpperCase();
  }

  isWord(offset = 0): boolean {
    const t = this.peek(offset);
    return t.type === TokenType.Identifier || t.type === TokenType.Keyword;
  }

  matchWord(word: string, offset = 0): boolean {
    return this.isWord(offset) && this.up(offset) === word;
  }

  matchAnyWord(words: ReadonlySet<string> | readonly string[], offset = 0): boolean {
    if (!this.isWord(offset)) return false;
    const up = this.up(offset);
    return Array.isArray(words) ? words.includes(up) : (words as ReadonlySet<string>).has(up);
  }

  /** Consume the next token when it is the given word. */
  acceptWord(...words: string[]): Token | null {
    if (this.isWord() && words.includes(this.up())) return this.advance();
    return null;
  }

  /** Consume the given word or record a parse issue and consume nothing. */
  expectWord(word: string, context: string): Token | null {
    const t = this.acceptWord(word);
    if (!t) this.addIssue(this.peek().range, `Expected ${word} ${context}`);
    return t;
  }

  isFullStop(offset = 0): boolean {
    const t = this.peek(offset);
    return t.type === TokenType.Punctuation && t.value === '.';
  }

  acceptFullStop(): Token | null {
    return this.isFullStop() ? this.advance() : null;
  }

  isPunct(ch: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.type === TokenType.Punctuation && t.value === ch;
  }

  acceptPunct(ch: string): Token | null {
    return this.isPunct(ch) ? this.advance() : null;
  }

  isOperator(op: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.type === TokenType.Operator && t.value === op;
  }

  /** True when the token at offset starts exactly where the one before it ends. */
  adjacentToPrevious(offset = 0): boolean {
    const idx = this.pos + offset;
    if (idx <= 0 || idx >= this.tokens.length) return false;
    return isAdjacent(this.tokens[idx - 1], this.tokens[idx]);
  }

  // -------------------------------------------------------------------------
  // Skipping
  // -------------------------------------------------------------------------

  /** Consume tokens up to and including the next full stop. */
  skipToFullStop(): void {
    while (!this.eof()) {
      const t = this.advance();
      if (t.type === TokenType.Punctuation && t.value === '.') break;
    }
  }

  /** Consume an EXEC SQL / EXEC CICS block; returns its text. */
  consumeExecBlock(): { text: string; token: Token } {
    const first = this.advance();
    const parts = [first.value];
    if (!/END-EXEC/i.test(first.value)) {
      while (!this.eof()) {
        const t = this.peek();
        if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) break;
        this.advance();
        parts.push(t.value);
        if (t.value.toUpperCase() === 'END-EXEC') break;
      }
    }
    const text = parts.join(' ');
    // Host variables (:NAME, :NAME:INDICATOR, :GROUP.FIELD) are references to data items.
    for (const m of text.matchAll(/:\s*([A-Za-z0-9][A-Za-z0-9-]*(?:\.[A-Za-z0-9][A-Za-z0-9-]*)*)/g)) {
      for (const part of m[1].split('.')) this.reference(part);
    }
    return { text, token: first };
  }

  // -------------------------------------------------------------------------
  // Issues and references
  // -------------------------------------------------------------------------

  addIssue(range: Range, message: string): void {
    this.issues.push({ message, range });
  }

  reference(name: string): void {
    this.referencedNames.add(name.toUpperCase());
  }
}
