/**
 * Tests for the lexer (tokenizer).
 */

import { tokenize } from '../src/lexer.js';
import { TokenType, SourceFormat } from '../src/types.js';

// ---------------------------------------------------------------------------
// Fixed-format source
// ---------------------------------------------------------------------------

describe('tokenize – fixed format', () => {

  test('strips sequence numbers', () => {
    const source = '000100 IDENTIFICATION DIVISION.                              \n';
    const { tokens } = tokenize(source);
    const seqToken = tokens.find(t => t.type === TokenType.SequenceNumber);
    expect(seqToken).toBeDefined();
    expect(seqToken?.value).toBe('000100');
  });

  test('recognises comment line (indicator *)', () => {
    const source = '000100* This is a comment                                    \n';
    const { tokens } = tokenize(source);
    const comment = tokens.find(t => t.type === TokenType.Comment);
    expect(comment).toBeDefined();
  });

  test('recognises comment line (indicator /)', () => {
    const source = '000100/ Page eject comment                                   \n';
    const { tokens } = tokenize(source);
    const comment = tokens.find(t => t.type === TokenType.Comment);
    expect(comment).toBeDefined();
  });

  test('tokenises keyword and identifier on code area', () => {
    // 6 chars seq, 1 char indicator space, then code starting col 8
    const source = '000100 MOVE WS-NAME TO WS-TARGET.                           \n';
    const { tokens } = tokenize(source);
    const keywords = tokens.filter(t => t.type === TokenType.Keyword).map(t => t.value.toUpperCase());
    expect(keywords).toContain('MOVE');
    expect(keywords).toContain('TO');
    const identifiers = tokens.filter(t => t.type === TokenType.Identifier).map(t => t.value.toUpperCase());
    expect(identifiers).toContain('WS-NAME');
    expect(identifiers).toContain('WS-TARGET');
  });

  test('tokenises string literal', () => {
    const source = "000100 MOVE 'HELLO' TO WS-NAME.                             \n";
    const { tokens } = tokenize(source);
    const lit = tokens.find(t => t.type === TokenType.Literal && t.value.includes('HELLO'));
    expect(lit).toBeDefined();
  });

  test('recognises COPY statement', () => {
    const source = '000100 COPY SQLCA.                                           \n';
    const { tokens } = tokenize(source);
    const copy = tokens.find(t => t.type === TokenType.CopyStatement);
    expect(copy).toBeDefined();
  });

  test('emits EOF token at end', () => {
    const source = '000100 STOP RUN.                                             \n';
    const { tokens } = tokenize(source);
    expect(tokens[tokens.length - 1].type).toBe(TokenType.EOF);
  });
});

// ---------------------------------------------------------------------------
// Free-format source
// ---------------------------------------------------------------------------

describe('tokenize – free format', () => {

  test('tokenises identifiers on full line', () => {
    const source = '>>FREE\nMOVE WS-NAME TO WS-TARGET.\n';
    const { tokens, finalFormat } = tokenize(source);
    expect(finalFormat).toBe(SourceFormat.Free);
    const identifiers = tokens.filter(t => t.type === TokenType.Identifier).map(t => t.value.toUpperCase());
    expect(identifiers).toContain('WS-NAME');
    expect(identifiers).toContain('WS-TARGET');
  });

  test('>>FIXED switches back to fixed format', () => {
    const source = '>>FREE\n>>FIXED\n';
    const { finalFormat } = tokenize(source);
    expect(finalFormat).toBe(SourceFormat.Fixed);
  });
});

// ---------------------------------------------------------------------------
// PROCESS statement
// ---------------------------------------------------------------------------

describe('tokenize – PROCESS statement', () => {

  test('extracts process options', () => {
    const source = 'PROCESS NOSTDTRUNC MONOPRC\nIDENTIFICATION DIVISION.\n';
    const { processOptions } = tokenize(source);
    expect(processOptions).toContain('NOSTDTRUNC');
    expect(processOptions).toContain('MONOPRC');
  });

  test('emits ProcessStatement token', () => {
    const source = 'PROCESS NOSTDTRUNC\n';
    const { tokens } = tokenize(source);
    expect(tokens.some(t => t.type === TokenType.ProcessStatement)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// EXEC SQL
// ---------------------------------------------------------------------------

describe('tokenize – EXEC SQL', () => {

  test('recognises EXEC SQL token', () => {
    const source = '000100 EXEC SQL SELECT 1 INTO :WS-VAR FROM SYSIBM.SYSDUMMY1 END-EXEC.\n';
    const { tokens } = tokenize(source);
    expect(tokens.some(t => t.type === TokenType.ExecSql)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Numeric literal / full-stop boundary
// ---------------------------------------------------------------------------

describe('tokenize – numeric literal vs full stop', () => {

  test('trailing dot after integer VALUE is emitted as separate Punctuation, not consumed into the literal', () => {
    // Reproduces: "VALUE 0." was lexed as a single Literal("0.") token, swallowing the
    // statement terminator and causing the parser to merge multiple data items.
    const source = '       01  WS-COUNT  PIC 9(3) VALUE 0.\n';
    const { tokens } = tokenize(source, SourceFormat.Free);
    const literals = tokens.filter(t => t.type === TokenType.Literal);
    // The integer literal must not include the dot
    const valueLit = literals.find(t => t.value === '0');
    expect(valueLit).toBeDefined();
    // The full stop must be a separate Punctuation token
    const dot = tokens.find(t => t.type === TokenType.Punctuation && t.value === '.');
    expect(dot).toBeDefined();
    // Sanity: no literal should end with a dot
    for (const lit of literals) {
      expect(lit.value.endsWith('.')).toBe(false);
    }
  });

  test('decimal point inside a numeric literal is kept (e.g. 9.5)', () => {
    const source = '       MOVE 9.5 TO WS-AMT.\n';
    const { tokens } = tokenize(source, SourceFormat.Free);
    const lit = tokens.find(t => t.type === TokenType.Literal && t.value === '9.5');
    expect(lit).toBeDefined();
  });

});

// ---------------------------------------------------------------------------
// Inline comment stripping
// ---------------------------------------------------------------------------

describe('tokenize – inline comments', () => {

  test('strips inline *> comments from code area', () => {
    const source = '000100 STOP RUN. *> end of program\n';
    const { tokens } = tokenize(source);
    // The 'end of program' words should not appear as identifiers
    const identifiers = tokens.filter(t => t.type === TokenType.Identifier).map(t => t.value.toUpperCase());
    expect(identifiers).not.toContain('END');
    expect(identifiers).not.toContain('PROGRAM');
  });
});
