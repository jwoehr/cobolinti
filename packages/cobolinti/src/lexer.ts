/**
 * Lexer / tokenizer for IBM i COBOL source.
 *
 * Handles:
 *  - Fixed-format source (sequence numbers cols 1-6, indicator col 7, code cols 8-72)
 *  - Free-format source (>>FREE / >>FIXED toggles)
 *  - Sequence number stripping
 *  - Comment lines (* and / in indicator area; inline *> comments)
 *  - PROCESS statement (IBM i compiler directive, first line)
 *  - EXEC SQL / EXEC CICS blocks
 *  - COPY, /COPY, /INCLUDE directives
 */

import {
  Position,
  Range,
  Token,
  TokenType,
  SourceFormat,
} from './types.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function makePosition(line: number, column: number): Position {
  return { line, column };
}

function makeRange(startLine: number, startCol: number, endLine: number, endCol: number): Range {
  return {
    start: makePosition(startLine, startCol),
    end: makePosition(endLine, endCol),
  };
}

// Reserved words treated as Keyword tokens (non-exhaustive, covers rule needs).
const KEYWORDS = new Set([
  'IDENTIFICATION', 'ENVIRONMENT', 'DATA', 'PROCEDURE',
  'DIVISION', 'SECTION', 'PROGRAM-ID', 'AUTHOR',
  'WORKING-STORAGE', 'LOCAL-STORAGE', 'LINKAGE', 'FILE',
  'MOVE', 'PERFORM', 'CALL', 'GO', 'TO', 'THRU', 'THROUGH',
  'ALTER', 'STOP', 'RUN', 'EVALUATE', 'WHEN', 'IF', 'ELSE',
  'END-EVALUATE', 'END-IF', 'END-PERFORM', 'END-CALL',
  'COPY', 'REPLACING', 'BY', 'OF', 'IN',
  'EXEC', 'SQL', 'CICS', 'END-EXEC',
  'PIC', 'PICTURE', 'VALUE', 'IS', 'ARE',
  'DEPENDING', 'ON', 'VARYING', 'UNTIL', 'TIMES',
  'NOT', 'AND', 'OR', 'TRUE', 'FALSE', 'OTHER', 'OTHERS',
  'DISPLAY', 'ACCEPT', 'OPEN', 'CLOSE', 'READ', 'WRITE', 'REWRITE', 'DELETE',
  'ADD', 'SUBTRACT', 'MULTIPLY', 'DIVIDE', 'COMPUTE',
  'STRING', 'UNSTRING', 'INSPECT', 'INITIALIZE',
  'SET', 'SEARCH', 'SORT', 'MERGE', 'RELEASE', 'RETURN',
  'EXIT', 'PARAGRAPH', 'CONTINUE', 'GOBACK',
  'PROCESS',
]);

/**
 * Pre-scan for SPECIAL-NAMES. DECIMAL-POINT IS COMMA. It changes how numeric
 * literals are tokenized, so it must be known before the first line is lexed.
 */
function hasDecimalPointIsComma(lines: string[]): boolean {
  return lines.some(line => {
    if (/^.{6}[*/]/.test(line) || /^\s*\*>/.test(line)) return false;
    return /\bDECIMAL-POINT\s+IS\s+COMMA\b/i.test(line);
  });
}

// ---------------------------------------------------------------------------
// Lexer
// ---------------------------------------------------------------------------

export interface LexerResult {
  tokens: Token[];
  /** Final format after processing all >>FREE/>>FIXED toggles. */
  finalFormat: SourceFormat;
  /** PROCESS options extracted from the first line, if present. */
  processOptions: string[];
}

/**
 * Tokenize IBM i COBOL source text.
 *
 * @param source  Raw source text (may contain \r\n line endings).
 * @param initialFormat  Starting format; default Fixed.
 */
export function tokenize(source: string, initialFormat: SourceFormat = SourceFormat.Fixed): LexerResult {
  const lines = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const tokens: Token[] = [];
  const processOptions: string[] = [];
  let format = initialFormat;
  const decimalComma = hasDecimalPointIsComma(lines);

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];

    // -----------------------------------------------------------------------
    // Check for >>FREE / >>FIXED format toggles (valid in both formats)
    // -----------------------------------------------------------------------
    const toggleMatch = rawLine.match(/^(\s*)(>>FREE|>>FIXED)\s*(\*>.*)?$/i);
    if (toggleMatch) {
      const directive = toggleMatch[2].toUpperCase();
      format = directive === '>>FREE' ? SourceFormat.Free : SourceFormat.Fixed;
      tokens.push({
        type: TokenType.FreeFormatToggle,
        value: toggleMatch[2],
        range: makeRange(lineIdx, 0, lineIdx, rawLine.length),
      });
      continue;
    }

    // -----------------------------------------------------------------------
    // Check for PROCESS statement (IBM i — only valid as first non-blank line)
    // -----------------------------------------------------------------------
    const processMatch = rawLine.match(/^(\s*)(PROCESS\b.*)/i);
    if (processMatch && tokens.length === 0) {
      const opts = processMatch[2]
        .replace(/^PROCESS\s+/i, '')
        .split(/[\s,]+/)
        .filter(Boolean);
      processOptions.push(...opts);
      tokens.push({
        type: TokenType.ProcessStatement,
        value: rawLine.trim(),
        range: makeRange(lineIdx, 0, lineIdx, rawLine.length),
      });
      continue;
    }

    if (format === SourceFormat.Fixed) {
      lexFixedLine(rawLine, lineIdx, tokens, decimalComma);
    } else {
      lexFreeLine(rawLine, lineIdx, tokens, decimalComma);
    }
  }

  tokens.push({
    type: TokenType.EOF,
    value: '',
    range: makeRange(lines.length, 0, lines.length, 0),
  });

  return { tokens, finalFormat: format, processOptions };
}

// ---------------------------------------------------------------------------
// Fixed-format line lexer
// ---------------------------------------------------------------------------

function lexFixedLine(rawLine: string, lineIdx: number, tokens: Token[], decimalComma: boolean): void {
  // Pad to at least 7 chars so indicator area access is safe
  const line = rawLine.padEnd(7, ' ');

  // Cols 1-6: sequence number (0-based index 0-5)
  const seqNum = line.substring(0, 6);
  if (seqNum.trim().length > 0) {
    tokens.push({
      type: TokenType.SequenceNumber,
      value: seqNum,
      range: makeRange(lineIdx, 0, lineIdx, 6),
    });
  }

  // Col 7: indicator area (0-based index 6)
  const indicator = line.length > 6 ? line[6] : ' ';

  if (indicator === '*' || indicator === '/') {
    // Comment line — emit entire line as comment
    tokens.push({
      type: TokenType.Comment,
      value: rawLine,
      range: makeRange(lineIdx, 0, lineIdx, rawLine.length),
    });
    return;
  }

  if (indicator === '-') {
    tokens.push({
      type: TokenType.Continuation,
      value: '-',
      range: makeRange(lineIdx, 6, lineIdx, 7),
    });
  }

  if (indicator === 'D' || indicator === 'd') {
    // Debug line — emit indicator, then lex the code area
    tokens.push({
      type: TokenType.IndicatorArea,
      value: indicator,
      range: makeRange(lineIdx, 6, lineIdx, 7),
    });
  }

  // Cols 8-72: code area (0-based index 7-71)
  const codeArea = rawLine.length > 7
    ? rawLine.substring(7, Math.min(rawLine.length, 72))
    : '';

  if (codeArea.trim().length > 0) {
    lexCodeArea(codeArea, lineIdx, 7, tokens, decimalComma);
  }

  // Cols 73+: ignored by the compiler. Record non-blank text so a rule can
  // report code that was pushed past the margin. The token starts at column 72.
  if (rawLine.length > 72 && rawLine.substring(72).trim().length > 0) {
    tokens.push({
      type: TokenType.OverflowText,
      value: rawLine.substring(71),
      range: makeRange(lineIdx, 71, lineIdx, rawLine.length),
    });
  }
}

// ---------------------------------------------------------------------------
// Free-format line lexer
// ---------------------------------------------------------------------------

function lexFreeLine(rawLine: string, lineIdx: number, tokens: Token[], decimalComma: boolean): void {
  if (rawLine.trim().length === 0) return;
  lexCodeArea(rawLine, lineIdx, 0, tokens, decimalComma);
}

// ---------------------------------------------------------------------------
// Code area tokenizer (shared between fixed and free format)
// ---------------------------------------------------------------------------

function lexCodeArea(
  code: string,
  lineIdx: number,
  colOffset: number,
  tokens: Token[],
  decimalComma: boolean,
): void {
  // Strip inline comments (*> ...)
  const inlineCommentIdx = code.indexOf('*>');
  const effective = inlineCommentIdx >= 0 ? code.substring(0, inlineCommentIdx) : code;

  // Check for /COPY or /INCLUDE (IFS-style copybook includes)
  const copyIncludeMatch = effective.match(/^(\s*)(\/COPY|\/INCLUDE)\s+(.*)/i);
  if (copyIncludeMatch) {
    tokens.push({
      type: TokenType.CopyStatement,
      value: effective.trim(),
      range: makeRange(lineIdx, colOffset, lineIdx, colOffset + effective.length),
    });
    return;
  }

  // Check for EXEC SQL block start
  const execSqlMatch = effective.match(/\bEXEC\s+SQL\b/i);
  if (execSqlMatch) {
    tokens.push({
      type: TokenType.ExecSql,
      value: effective.trim(),
      range: makeRange(lineIdx, colOffset, lineIdx, colOffset + effective.length),
    });
    return;
  }

  // Check for EXEC CICS block start
  const execCicsMatch = effective.match(/\bEXEC\s+CICS\b/i);
  if (execCicsMatch) {
    tokens.push({
      type: TokenType.ExecCics,
      value: effective.trim(),
      range: makeRange(lineIdx, colOffset, lineIdx, colOffset + effective.length),
    });
    return;
  }

  // Check for COPY statement
  const copyMatch = effective.match(/\bCOPY\b/i);
  if (copyMatch) {
    tokens.push({
      type: TokenType.CopyStatement,
      value: effective.trim(),
      range: makeRange(lineIdx, colOffset, lineIdx, colOffset + effective.length),
    });
    return;
  }

  // General token scanning
  let pos = 0;

  while (pos < effective.length) {
    // Skip whitespace
    if (effective[pos] === ' ' || effective[pos] === '\t') {
      pos++;
      continue;
    }

    // Alphanumeric literal (single or double quoted)
    if (effective[pos] === "'" || effective[pos] === '"') {
      const quote = effective[pos];
      let end = pos + 1;
      while (end < effective.length) {
        if (effective[end] === quote) {
          if (effective[end + 1] === quote) {
            end += 2; // escaped quote
          } else {
            end++;
            break;
          }
        } else {
          end++;
        }
      }
      tokens.push({
        type: TokenType.Literal,
        value: effective.substring(pos, end),
        range: makeRange(lineIdx, colOffset + pos, lineIdx, colOffset + end),
      });
      pos = end;
      continue;
    }

    // Numeric literal, or a user-defined word that starts with digits such as 1000-MAIN
    if (/[0-9]/.test(effective[pos]) || (effective[pos] === '-' && /[0-9]/.test(effective[pos + 1] ?? ''))) {
      let end = pos + 1;
      while (end < effective.length) {
        if (/[0-9]/.test(effective[end])) {
          end++;
        } else if (
          (decimalComma ? effective[end] === ',' : effective[end] === '.') &&
          /[0-9]/.test(effective[end + 1] ?? '')
        ) {
          // A dot (or a comma under DECIMAL-POINT IS COMMA) is a decimal point only
          // when the next character is also a digit. A trailing dot (e.g. "0." at end
          // of statement) is a full-stop terminator and must not be consumed.
          end++;
        } else {
          break;
        }
      }
      // Digits followed directly by a letter or hyphen form a word, e.g. "1000-MAIN".
      const wordMatch = effective[pos] !== '-' && /^[0-9]+[A-Za-z\-_][A-Za-z0-9\-_]*/.exec(effective.substring(pos));
      if (wordMatch && /[A-Za-z]/.test(wordMatch[0]) && wordMatch[0].length > end - pos) {
        end = pos + wordMatch[0].length;
        tokens.push({
          type: TokenType.Identifier,
          value: effective.substring(pos, end),
          range: makeRange(lineIdx, colOffset + pos, lineIdx, colOffset + end),
        });
        pos = end;
        continue;
      }
      tokens.push({
        type: TokenType.Literal,
        value: effective.substring(pos, end),
        range: makeRange(lineIdx, colOffset + pos, lineIdx, colOffset + end),
      });
      pos = end;
      continue;
    }

    // Identifier / keyword: starts with letter, contains letters/digits/hyphens
    if (/[A-Za-z]/.test(effective[pos])) {
      let end = pos + 1;
      while (end < effective.length && /[A-Za-z0-9\-_]/.test(effective[end])) end++;
      const word = effective.substring(pos, end);
      const upper = word.toUpperCase();
      tokens.push({
        type: KEYWORDS.has(upper) ? TokenType.Keyword : TokenType.Identifier,
        value: word,
        range: makeRange(lineIdx, colOffset + pos, lineIdx, colOffset + end),
      });
      pos = end;
      continue;
    }

    // Punctuation
    if ('.,;()[]:'.includes(effective[pos])) {
      tokens.push({
        type: TokenType.Punctuation,
        value: effective[pos],
        range: makeRange(lineIdx, colOffset + pos, lineIdx, colOffset + pos + 1),
      });
      pos++;
      continue;
    }

    // Operators
    if ('+-*/=<>'.includes(effective[pos])) {
      tokens.push({
        type: TokenType.Operator,
        value: effective[pos],
        range: makeRange(lineIdx, colOffset + pos, lineIdx, colOffset + pos + 1),
      });
      pos++;
      continue;
    }

    // Anything else: skip
    pos++;
  }
}
