/**
 * Tests for the parser.
 */

import { tokenize } from '../src/lexer.js';
import { preprocess } from '../src/preprocessor.js';
import { parse } from '../src/parser.js';
import { NodeType, SourceFormat } from '../src/types.js';

function parseSource(source: string) {
  const { tokens, finalFormat, processOptions } = tokenize(source, SourceFormat.Fixed);
  const pre = preprocess(tokens, processOptions, finalFormat);
  return parse(pre.tokens, pre.sourceFormat, pre.processOptions);
}

// ---------------------------------------------------------------------------
// Minimal valid program
// ---------------------------------------------------------------------------

const MINIMAL_PROGRAM = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TESTPGM.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 01 WS-AGE  PIC 9(3).
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     STOP RUN.
`;

describe('parser – compilation unit', () => {

  test('produces CompilationUnit node', () => {
    const unit = parseSource(MINIMAL_PROGRAM);
    expect(unit.type).toBe(NodeType.CompilationUnit);
  });

  test('detects PROGRAM-ID', () => {
    const unit = parseSource(MINIMAL_PROGRAM);
    expect(unit.identificationDivision?.programId).toBe('TESTPGM');
  });
});

// ---------------------------------------------------------------------------
// Data division
// ---------------------------------------------------------------------------

describe('parser – data division', () => {

  test('parses working storage items', () => {
    const unit = parseSource(MINIMAL_PROGRAM);
    expect(unit.dataDivision).toBeDefined();
    const ws = unit.dataDivision!.workingStorage;
    expect(ws.length).toBeGreaterThanOrEqual(2);
    expect(ws.map(i => i.name)).toContain('WS-NAME');
    expect(ws.map(i => i.name)).toContain('WS-AGE');
  });

  test('extracts PIC clause', () => {
    const unit = parseSource(MINIMAL_PROGRAM);
    const wsName = unit.dataDivision!.workingStorage.find(i => i.name === 'WS-NAME');
    expect(wsName?.picClause).toBe('X(20)');
  });

  test('records data item level', () => {
    const unit = parseSource(MINIMAL_PROGRAM);
    const ws = unit.dataDivision!.workingStorage;
    expect(ws.every(i => i.level === 1)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Procedure division
// ---------------------------------------------------------------------------

describe('parser – procedure division', () => {

  test('parses paragraphs', () => {
    const unit = parseSource(MINIMAL_PROGRAM);
    expect(unit.procedureDivision).toBeDefined();
    const names = unit.procedureDivision!.paragraphs.map(p => p.name);
    expect(names).toContain('MAIN-PARA');
  });

  test('recognises STOP RUN statement', () => {
    const unit = parseSource(MINIMAL_PROGRAM);
    const para = unit.procedureDivision!.paragraphs.find(p => p.name === 'MAIN-PARA');
    expect(para).toBeDefined();
    const hasStopRun = para!.statements.some(s => s.type === NodeType.StopRunStatement);
    expect(hasStopRun).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// ALTER statement detection
// ---------------------------------------------------------------------------

describe('parser – ALTER statement', () => {

  const SOURCE_WITH_ALTER = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. ALTERPGM.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     ALTER PARA-A TO PROCEED TO PARA-B.
000600     STOP RUN.
`;

  test('detects ALTER statement in paragraph', () => {
    const unit = parseSource(SOURCE_WITH_ALTER);
    const para = unit.procedureDivision!.paragraphs.find(p => p.name === 'MAIN-PARA');
    expect(para).toBeDefined();
    expect(para!.statements.some(s => s.type === NodeType.AlterStatement)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// GO TO statement detection
// ---------------------------------------------------------------------------

describe('parser – GO TO statement', () => {

  const SOURCE_WITH_GOTO = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. GOTOPGM.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     GO TO OTHER-PARA.
000600 OTHER-PARA.
000700     STOP RUN.
`;

  test('detects GO TO statement in paragraph', () => {
    const unit = parseSource(SOURCE_WITH_GOTO);
    const para = unit.procedureDivision!.paragraphs.find(p => p.name === 'MAIN-PARA');
    expect(para).toBeDefined();
    const goTo = para!.statements.find(s => s.type === NodeType.GoToStatement);
    expect(goTo).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// PROCESS options
// ---------------------------------------------------------------------------

describe('parser – PROCESS options', () => {

  test('captures PROCESS options in compilation unit', () => {
    const source = 'PROCESS NOSTDTRUNC MONOPRC\n' + MINIMAL_PROGRAM;
    const unit = parseSource(source);
    expect(unit.processOptions).toContain('NOSTDTRUNC');
    expect(unit.processOptions).toContain('MONOPRC');
  });
});
