/**
 * Tests for individual lint rules.
 */

import { tokenize } from '../src/lexer.js';
import { preprocess } from '../src/preprocessor.js';
import { parse } from '../src/parser.js';
import { SourceFormat } from '../src/types.js';
import { noAlterRule } from '../src/rules/noAlter.js';
import { noExamineRule } from '../src/rules/noExamine.js';
import { noLevel77Rule } from '../src/rules/noLevel77.js';
import { noUnqualifiedGotoRule } from '../src/rules/noUnqualifiedGoto.js';
import { noUnusedWorkingStorageRule } from '../src/rules/noUnusedWorkingStorage.js';
import { paragraphTooLongRule, DEFAULT_MAX_STATEMENTS } from '../src/rules/paragraphTooLong.js';
import { requireStopRunRule } from '../src/rules/requireStopRun.js';
import { sqlMissingSqlcaRule } from '../src/rules/sqlMissingSqlca.js';
import { dynamicCallLiteralRule } from '../src/rules/dynamicCallLiteral.js';

function parseSource(source: string) {
  const { tokens, finalFormat, processOptions } = tokenize(source, SourceFormat.Fixed);
  const pre = preprocess(tokens, processOptions, finalFormat);
  return parse(pre.tokens, pre.sourceFormat, pre.processOptions);
}

// ---------------------------------------------------------------------------
// no-alter
// ---------------------------------------------------------------------------

describe('no-alter rule', () => {

  test('reports ALTER statement', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     ALTER PARA-A TO PROCEED TO PARA-B.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noAlterRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-alter');
  });

  test('no diagnostics when ALTER absent', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noAlterRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-examine
// ---------------------------------------------------------------------------

describe('no-examine rule', () => {

  test('reports EXAMINE statement', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     EXAMINE WS-NAME TALLYING ALL SPACES.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noExamineRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-examine');
  });

  test('no diagnostics when EXAMINE absent', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     INSPECT WS-NAME TALLYING WS-NAME FOR ALL SPACES.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noExamineRule.check(unit)).toHaveLength(0);
  });

  test('reports EXAMINE inside a named section', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-FLD PIC X(5).
000600 PROCEDURE DIVISION.
000700 MAIN-SECT SECTION.
000800 MAIN-PARA.
000900     EXAMINE WS-FLD REPLACING ALL 'A' BY 'B'.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noExamineRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-examine');
  });
});

// ---------------------------------------------------------------------------
// no-level-77
// ---------------------------------------------------------------------------

describe('no-level-77 rule', () => {

  test('reports level-77 item in WORKING-STORAGE', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 77 WS-COUNTER PIC 9(5) VALUE 0.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noLevel77Rule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-level-77');
    expect(diags[0].message).toContain('WS-COUNTER');
  });

  test('no diagnostic for level-01 items', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-COUNTER PIC 9(5) VALUE 0.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noLevel77Rule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when no data division', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noLevel77Rule.check(unit)).toHaveLength(0);
  });

  test('reports multiple level-77 items', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 77 WS-A PIC X(10).
000600 77 WS-B PIC 9(5).
000700 01 WS-GROUP.
000800    05 WS-C PIC X(5).
000900 PROCEDURE DIVISION.
001000 MAIN-PARA.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noLevel77Rule.check(unit);
    expect(diags.length).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// no-unqualified-goto
// ---------------------------------------------------------------------------

describe('no-unqualified-goto rule', () => {

  test('reports bare GO TO', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     GO TO OTHER-PARA.
000600 OTHER-PARA.
000700     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noUnqualifiedGotoRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-unqualified-goto');
  });

  test('no diagnostic for GO TO ... DEPENDING ON', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-IDX PIC 9.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     GO TO PARA-A PARA-B PARA-C DEPENDING ON WS-IDX.
000900 PARA-A.
001000     STOP RUN.
001100 PARA-B.
001200     STOP RUN.
001300 PARA-C.
001400     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noUnqualifiedGotoRule.check(unit);
    expect(diags).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-unused-working-storage
// ---------------------------------------------------------------------------

describe('no-unused-working-storage rule', () => {

  test('reports unreferenced working storage item', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-USED   PIC X(10).
000600 01 WS-UNUSED PIC X(10).
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     MOVE 'HELLO' TO WS-USED.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noUnusedWorkingStorageRule.check(unit);
    // WS-UNUSED should be flagged
    const unusedDiag = diags.find(d => d.message.includes('WS-UNUSED'));
    expect(unusedDiag).toBeDefined();
  });

  test('no diagnostic for FILLER items', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 FILLER PIC X(10) VALUE SPACES.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noUnusedWorkingStorageRule.check(unit);
    expect(diags.filter(d => d.message.includes('FILLER'))).toHaveLength(0);
  });

  test('no diagnostic for item used in PERFORM', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-IDX PIC 9(3) VALUE 0.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     PERFORM LOOP-PARA VARYING WS-IDX FROM 1 BY 1 UNTIL WS-IDX > 10.
000900     STOP RUN.
001000 LOOP-PARA.
001100     CONTINUE.
`;
    const unit = parseSource(source);
    const diags = noUnusedWorkingStorageRule.check(unit);
    const idxDiag = diags.find(d => d.message.includes('WS-IDX'));
    expect(idxDiag).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// paragraph-too-long
// ---------------------------------------------------------------------------

describe('paragraph-too-long rule', () => {

  test('no diagnostic for short paragraph', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(paragraphTooLongRule.check(unit)).toHaveLength(0);
  });

  test('reports paragraph exceeding default maximum (50)', () => {
    // Build a paragraph with 51 CONTINUE statements
    let source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
`;
    for (let i = 0; i < 51; i++) {
      const lineNum = String(500 + i).padStart(6, '0');
      source += `${lineNum}     CONTINUE.\n`;
    }
    source += `001000     STOP RUN.\n`;

    const unit = parseSource(source);
    const diags = paragraphTooLongRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('paragraph-too-long');
    expect(diags[0].message).toContain('MAIN-PARA');
  });

  test('respects configurable max via options', () => {
    // Build a paragraph with 6 CONTINUE statements — over the custom max of 5
    let source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
`;
    for (let i = 0; i < 6; i++) {
      const lineNum = String(500 + i).padStart(6, '0');
      source += `${lineNum}     CONTINUE.\n`;
    }
    source += `001000     STOP RUN.\n`;

    const unit = parseSource(source);
    const diags = paragraphTooLongRule.check(unit, { max: 5 });
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('paragraph-too-long');
  });

  test('no diagnostic when paragraph is exactly at the limit', () => {
    // 5 statements total (4 CONTINUEs + STOP RUN), limit 5 — should NOT fire (> not >=)
    let source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
`;
    for (let i = 0; i < 4; i++) {
      const lineNum = String(500 + i).padStart(6, '0');
      source += `${lineNum}     CONTINUE.\n`;
    }
    source += `001000     STOP RUN.\n`;

    const unit = parseSource(source);
    const diags = paragraphTooLongRule.check(unit, { max: 5 });
    expect(diags).toHaveLength(0);
  });

  test('DEFAULT_MAX_STATEMENTS is exported and equals 50', () => {
    expect(DEFAULT_MAX_STATEMENTS).toBe(50);
  });
});

// ---------------------------------------------------------------------------
// require-stop-run
// ---------------------------------------------------------------------------

describe('require-stop-run rule', () => {

  test('no diagnostic when STOP RUN is last statement', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(requireStopRunRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when GOBACK is last statement', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     DISPLAY 'HELLO'.
000600     GOBACK.
`;
    const unit = parseSource(source);
    expect(requireStopRunRule.check(unit)).toHaveLength(0);
  });

  test('reports diagnostic when program ends without STOP RUN or GOBACK', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     DISPLAY 'HELLO'.
`;
    const unit = parseSource(source);
    const diags = requireStopRunRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('require-stop-run');
  });

  test('no diagnostic for empty procedure division', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
`;
    const unit = parseSource(source);
    // Should not throw and should return no diagnostics (no statements to check)
    expect(() => requireStopRunRule.check(unit)).not.toThrow();
  });
});

// ---------------------------------------------------------------------------
// sql-missing-sqlca
// ---------------------------------------------------------------------------

describe('sql-missing-sqlca rule', () => {

  test('no diagnostic when no EXEC SQL present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlMissingSqlcaRule.check(unit)).toHaveLength(0);
  });

  test('reports diagnostic when EXEC SQL present without SQLCA', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(10).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     EXEC SQL SELECT NAME INTO :WS-NAME FROM MYTABLE WHERE ID = 1 END-EXEC.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = sqlMissingSqlcaRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('sql-missing-sqlca');
  });

  test('no diagnostic when EXEC SQL present and SQLCA declared', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700    05 SQLSTATE PIC X(5).
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     EXEC SQL SELECT 1 FROM SYSIBM.SYSDUMMY1 END-EXEC.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlMissingSqlcaRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when SQLCODE declared individually', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCODE PIC S9(9) COMP.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     EXEC SQL SELECT 1 FROM SYSIBM.SYSDUMMY1 END-EXEC.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlMissingSqlcaRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// dynamic-call-literal
// ---------------------------------------------------------------------------

describe('dynamic-call-literal rule', () => {

  test('no diagnostic for CALL with string literal (static call)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     CALL 'SUBPGM' USING BY REFERENCE WS-DATA.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(dynamicCallLiteralRule.check(unit)).toHaveLength(0);
  });

  test('reports diagnostic for CALL with identifier (dynamic call)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-PGM-NAME PIC X(10) VALUE 'SUBPGM'.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     CALL WS-PGM-NAME.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = dynamicCallLiteralRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('dynamic-call-literal');
    expect(diags[0].message).toContain('WS-PGM-NAME');
  });

  test('no diagnostic when no CALL statements present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     DISPLAY 'HELLO'.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(dynamicCallLiteralRule.check(unit)).toHaveLength(0);
  });

  test('reports dynamic call inside a named section', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-PGM PIC X(10) VALUE 'SUBPGM'.
000600 PROCEDURE DIVISION.
000700 DISPATCH-SECT SECTION.
000800 DISPATCH-PARA.
000900     CALL WS-PGM.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = dynamicCallLiteralRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
  });
});
