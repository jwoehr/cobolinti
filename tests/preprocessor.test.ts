/**
 * Tests for the preprocessor.
 */

import { tokenize } from '../src/lexer.js';
import { preprocess } from '../src/preprocessor.js';
import { TokenType, SourceFormat } from '../src/types.js';

function lex(source: string) {
  return tokenize(source, SourceFormat.Fixed);
}

describe('preprocess', () => {

  test('strips SequenceNumber tokens', () => {
    const { tokens, processOptions, finalFormat } = lex('000100 STOP RUN.\n');
    const result = preprocess(tokens, processOptions, finalFormat);
    expect(result.tokens.some(t => t.type === TokenType.SequenceNumber)).toBe(false);
  });

  test('strips Comment tokens', () => {
    const source = '000100* This is a comment\n000200 STOP RUN.\n';
    const { tokens, processOptions, finalFormat } = lex(source);
    const result = preprocess(tokens, processOptions, finalFormat);
    expect(result.tokens.some(t => t.type === TokenType.Comment)).toBe(false);
  });

  test('records COPY directives and keeps CopyStatement token', () => {
    const source = '000100 COPY SQLCA.\n';
    const { tokens, processOptions, finalFormat } = lex(source);
    const result = preprocess(tokens, processOptions, finalFormat);
    expect(result.copyDirectives.length).toBe(1);
    expect(result.copyDirectives[0].memberName?.toUpperCase()).toBe('SQLCA');
    expect(result.tokens.some(t => t.type === TokenType.CopyStatement)).toBe(true);
  });

  test('parses /COPY library/member form', () => {
    const source = '000100 /COPY MYLIB/MYMBR\n';
    const { tokens, processOptions, finalFormat } = lex(source);
    const result = preprocess(tokens, processOptions, finalFormat);
    const directive = result.copyDirectives[0];
    expect(directive).toBeDefined();
    expect(directive.library?.toUpperCase()).toBe('MYLIB');
    expect(directive.memberName?.toUpperCase()).toBe('MYMBR');
  });

  test('passes through PROCESS options', () => {
    const source = 'PROCESS NOSTDTRUNC\n000100 STOP RUN.\n';
    const { tokens, processOptions, finalFormat } = lex(source);
    const result = preprocess(tokens, processOptions, finalFormat);
    expect(result.processOptions).toContain('NOSTDTRUNC');
  });

  test('EOF token is preserved', () => {
    const { tokens, processOptions, finalFormat } = lex('000100 STOP RUN.\n');
    const result = preprocess(tokens, processOptions, finalFormat);
    expect(result.tokens[result.tokens.length - 1].type).toBe(TokenType.EOF);
  });
});
