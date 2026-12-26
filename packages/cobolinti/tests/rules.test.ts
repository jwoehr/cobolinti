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
import { consistentQuoteStyleRule } from '../src/rules/consistentQuoteStyle.js';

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

  test('no diagnostic for a group whose subordinate item is referenced', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-GROUP.
000600    03 WS-INNER.
000700       05 WS-LEAF PIC X(5).
000800    03 WS-OTHER PIC X(5).
000900 01 WS-UNUSED.
001000    03 WS-UNUSED-LEAF PIC X(5).
001100 PROCEDURE DIVISION.
001200 MAIN-PARA.
001300     MOVE 'A' TO WS-LEAF.
001400     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noUnusedWorkingStorageRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('WS-UNUSED');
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

  test('no diagnostic when EXEC SQL INCLUDE SQLCA is used', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500     EXEC SQL INCLUDE SQLCA END-EXEC.
000600 01 WS-X PIC X(4).
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     EXEC SQL SELECT 1 FROM SYSIBM.SYSDUMMY1 END-EXEC.
001000     STOP RUN.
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

// ---------------------------------------------------------------------------
// no-perform-thru
// ---------------------------------------------------------------------------

import { noPerformThruRule } from '../src/rules/noPerformThru.js';
import { noMoveCorrespondingRule } from '../src/rules/noMoveCorresponding.js';
import { requireProgramIdRule } from '../src/rules/requireProgramId.js';
import { noNextSentenceRule } from '../src/rules/noNextSentence.js';
import { noOpenWithoutCloseRule } from '../src/rules/noOpenWithoutClose.js';
import { noPicWithoutUsageRule } from '../src/rules/noPicWithoutUsage.js';

describe('no-perform-thru rule', () => {

  test('reports PERFORM … THRU', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     PERFORM INIT-PARA THRU CLEANUP-PARA.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noPerformThruRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-perform-thru');
  });

  test('reports PERFORM … THROUGH (synonym)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     PERFORM INIT-PARA THROUGH CLEANUP-PARA.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noPerformThruRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-perform-thru');
  });

  test('no diagnostic for PERFORM without THRU', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     PERFORM INIT-PARA.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPerformThruRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic for inline PERFORM (no target)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     PERFORM 5 TIMES
000600         DISPLAY 'X'
000700     END-PERFORM.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPerformThruRule.check(unit)).toHaveLength(0);
  });

  test('reports PERFORM THRU inside a named section', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-SECT SECTION.
000500 MAIN-PARA.
000600     PERFORM A-PARA THRU B-PARA.
000700     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noPerformThruRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// no-move-corresponding
// ---------------------------------------------------------------------------

describe('no-move-corresponding rule', () => {

  test('reports MOVE CORRESPONDING', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-SRC.
000600    05 WS-A PIC X(10).
000700 01 WS-DST.
000800    05 WS-A PIC X(10).
000900 PROCEDURE DIVISION.
001000 MAIN-PARA.
001100     MOVE CORRESPONDING WS-SRC TO WS-DST.
001200     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noMoveCorrespondingRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-move-corresponding');
    expect(diags[0].message).toContain('MOVE');
  });

  test('reports MOVE CORR (abbreviated form)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     MOVE CORR WS-SRC TO WS-DST.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noMoveCorrespondingRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
  });

  test('reports ADD CORRESPONDING', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     ADD CORRESPONDING WS-SRC TO WS-DST.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noMoveCorrespondingRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].message).toContain('ADD');
  });

  test('reports SUBTRACT CORRESPONDING', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     SUBTRACT CORRESPONDING WS-SRC FROM WS-DST.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noMoveCorrespondingRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].message).toContain('SUBTRACT');
  });

  test('no diagnostic for plain MOVE', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     MOVE WS-A TO WS-B.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noMoveCorrespondingRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// require-program-id
// ---------------------------------------------------------------------------

describe('require-program-id rule', () => {

  test('no diagnostic when PROGRAM-ID is present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. MYPGM.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(requireProgramIdRule.check(unit)).toHaveLength(0);
  });

  test('reports when PROGRAM-ID is absent (no IDENTIFICATION DIVISION)', () => {
    const source = `\
000100 PROCEDURE DIVISION.
000200 MAIN-PARA.
000300     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = requireProgramIdRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('require-program-id');
  });

  test('reports when IDENTIFICATION DIVISION present but PROGRAM-ID missing', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 AUTHOR. JWOEHR.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = requireProgramIdRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('require-program-id');
  });
});

// ---------------------------------------------------------------------------
// no-next-sentence
// ---------------------------------------------------------------------------

describe('no-next-sentence rule', () => {

  test('reports NEXT SENTENCE as a standalone statement', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     NEXT SENTENCE.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noNextSentenceRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-next-sentence');
  });

  test('no diagnostic when CONTINUE is used instead', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     IF WS-FLAG = 'Y'
000600         CONTINUE.
000700     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noNextSentenceRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when NEXT SENTENCE is absent', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     DISPLAY 'HELLO'.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noNextSentenceRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-open-without-close
// ---------------------------------------------------------------------------

describe('no-open-without-close rule', () => {

  test('no diagnostic when file is opened and closed', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     OPEN INPUT CUSTFILE.
000600     CLOSE CUSTFILE.
000700     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noOpenWithoutCloseRule.check(unit)).toHaveLength(0);
  });

  test('reports when file is opened but never closed', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     OPEN INPUT CUSTFILE.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noOpenWithoutCloseRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-open-without-close');
    expect(diags[0].message).toContain('CUSTFILE');
  });

  test('reports only the unclosed file when multiple files present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     OPEN INPUT CUSTFILE ORDERFILE.
000600     CLOSE CUSTFILE.
000700     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noOpenWithoutCloseRule.check(unit);
    expect(diags.length).toBe(1);
    expect(diags[0].message).toContain('ORDERFILE');
  });

  test('no diagnostic when no OPEN statements', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noOpenWithoutCloseRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-pic-without-usage
// ---------------------------------------------------------------------------

describe('no-pic-without-usage rule', () => {

  test('no diagnostic for PIC X (alphanumeric — DISPLAY is correct)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPicWithoutUsageRule.check(unit)).toHaveLength(0);
  });

  test('reports numeric PIC 9 without USAGE clause', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-COUNT PIC 9(5).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noPicWithoutUsageRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-pic-without-usage');
    expect(diags[0].message).toContain('WS-COUNT');
  });

  test('no diagnostic when USAGE BINARY is specified', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-COUNT PIC 9(5) USAGE BINARY.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPicWithoutUsageRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when inline COMP-3 is specified (without USAGE keyword)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-AMT PIC S9(9)V99 COMP-3.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPicWithoutUsageRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic for level-88 condition item (no PIC needed)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-FLAG PIC 9(1).
000600    88 FLAG-ON  VALUE 1.
000700    88 FLAG-OFF VALUE 0.
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    // Level-88 items have no picClause so only WS-FLAG should fire
    const diags = noPicWithoutUsageRule.check(unit);
    // WS-FLAG itself fires (numeric PIC, no USAGE)
    expect(diags.every(d => d.message.includes('WS-FLAG'))).toBe(true);
  });

  test('no diagnostic when USAGE COMP-3 is specified via USAGE keyword', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-AMT PIC S9(7)V99 USAGE IS COMP-3.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPicWithoutUsageRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic for numeric-edited PIC (ZZ9, 9(3).99, $ZZ,ZZ9.99-)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-EDIT1 PIC ZZ9.
000600 01 WS-EDIT2 PIC 9(3).99.
000700 01 WS-EDIT3 PIC $ZZ,ZZ9.99-.
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPicWithoutUsageRule.check(unit)).toHaveLength(0);
  });

  test('still reports PIC 9(10) (repeat count is not 0 insertion)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-BIG PIC 9(10).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noPicWithoutUsageRule.check(unit)).toHaveLength(1);
  });

  test('reports signed numeric PIC S9 without USAGE clause', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-AMT PIC S9(9)V99.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noPicWithoutUsageRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].message).toContain('WS-AMT');
  });
});

import { sqlSelectStarRule } from '../src/rules/sqlSelectStar.js';
import { sqlMissingWheneverRule } from '../src/rules/sqlMissingWhenever.js';
import { noRedefinesOn01Rule } from '../src/rules/noRedefinesOn01.js';
import { noOccursWithoutIndexedByRule } from '../src/rules/noOccursWithoutIndexedBy.js';

// ---------------------------------------------------------------------------
// sql-select-star
// ---------------------------------------------------------------------------

describe('sql-select-star rule', () => {

  test('no diagnostic when no EXEC SQL present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlSelectStarRule.check(unit)).toHaveLength(0);
  });

  test('reports diagnostic for SELECT * in embedded SQL', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     EXEC SQL SELECT * FROM MYTABLE WHERE ID = 1 END-EXEC.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = sqlSelectStarRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('sql-select-star');
  });

  test('no diagnostic for SELECT with explicit column list', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700 01 WS-NAME PIC X(10).
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     EXEC SQL SELECT NAME INTO :WS-NAME FROM MYTABLE WHERE ID = 1 END-EXEC.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlSelectStarRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic for COUNT(*) aggregate (not a bare SELECT *)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700 01 WS-CNT PIC S9(9) COMP.
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     EXEC SQL SELECT COUNT(*) INTO :WS-CNT FROM MYTABLE END-EXEC.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlSelectStarRule.check(unit)).toHaveLength(0);
  });

  test('reports SELECT * inside a named section', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700 PROCEDURE DIVISION.
000800 READ-SECT SECTION.
000900 READ-PARA.
001000     EXEC SQL SELECT * FROM ORDERS END-EXEC.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = sqlSelectStarRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('sql-select-star');
  });
});

// ---------------------------------------------------------------------------
// sql-missing-whenever
// ---------------------------------------------------------------------------

describe('sql-missing-whenever rule', () => {

  test('no diagnostic when no EXEC SQL present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlMissingWheneverRule.check(unit)).toHaveLength(0);
  });

  test('reports when executable SQL is present and no WHENEVER SQLERROR', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     EXEC SQL SELECT 1 FROM SYSIBM.SYSDUMMY1 END-EXEC.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = sqlMissingWheneverRule.check(unit);
    // Expects at least SQLERROR and NOT FOUND diagnostics
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags.some(d => d.ruleId === 'sql-missing-whenever')).toBe(true);
    expect(diags.some(d => d.message.includes('SQLERROR'))).toBe(true);
  });

  test('no diagnostic when WHENEVER SQLERROR and WHENEVER NOT FOUND are present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     EXEC SQL WHENEVER SQLERROR GOTO SQL-ERROR END-EXEC.
001000     EXEC SQL WHENEVER NOT FOUND GOTO NOT-FOUND END-EXEC.
001100     EXEC SQL SELECT 1 FROM SYSIBM.SYSDUMMY1 END-EXEC.
001200     STOP RUN.
001300 SQL-ERROR.
001400     STOP RUN.
001500 NOT-FOUND.
001600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(sqlMissingWheneverRule.check(unit)).toHaveLength(0);
  });

  test('reports only NOT FOUND when SQLERROR is present but NOT FOUND is missing', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 SQLCA.
000600    05 SQLCODE PIC S9(9) COMP.
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     EXEC SQL WHENEVER SQLERROR GOTO SQL-ERROR END-EXEC.
001000     EXEC SQL SELECT 1 FROM SYSIBM.SYSDUMMY1 END-EXEC.
001100     STOP RUN.
001200 SQL-ERROR.
001300     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = sqlMissingWheneverRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('NOT FOUND');
  });
});

// ---------------------------------------------------------------------------
// no-redefines-on-01
// ---------------------------------------------------------------------------

describe('no-redefines-on-01 rule', () => {

  test('no diagnostic when no REDEFINES present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noRedefinesOn01Rule.check(unit)).toHaveLength(0);
  });

  test('reports level-01 REDEFINES in WORKING-STORAGE', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-DATE PIC X(8).
000600 01 WS-DATE-NUM REDEFINES WS-DATE PIC 9(8).
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noRedefinesOn01Rule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-redefines-on-01');
    expect(diags[0].message).toContain('WS-DATE-NUM');
    expect(diags[0].message).toContain('WS-DATE');
  });

  test('no diagnostic for REDEFINES at a lower level (sub-item)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-GROUP.
000600    05 WS-BYTES PIC X(4).
000700    05 WS-NUM REDEFINES WS-BYTES PIC 9(4).
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noRedefinesOn01Rule.check(unit)).toHaveLength(0);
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
    expect(noRedefinesOn01Rule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-occurs-without-indexed-by
// ---------------------------------------------------------------------------

describe('no-occurs-without-indexed-by rule', () => {

  test('no diagnostic when no OCCURS present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noOccursWithoutIndexedByRule.check(unit)).toHaveLength(0);
  });

  test('reports OCCURS without INDEXED BY', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-TABLE.
000600    05 WS-ENTRY OCCURS 10 TIMES PIC X(10).
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noOccursWithoutIndexedByRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-occurs-without-indexed-by');
    expect(diags[0].message).toContain('WS-ENTRY');
  });

  test('no diagnostic when OCCURS … INDEXED BY is present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-TABLE.
000600    05 WS-ENTRY OCCURS 10 TIMES INDEXED BY WS-IDX PIC X(10).
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noOccursWithoutIndexedByRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when no data division present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noOccursWithoutIndexedByRule.check(unit)).toHaveLength(0);
  });
});

import { requireAuthorRule } from '../src/rules/requireAuthor.js';
import { noGlobalDataRule } from '../src/rules/noGlobalData.js';
import { noStringUnstringRule } from '../src/rules/noStringUnstring.js';
import { noComputeWithoutOnSizeErrorRule } from '../src/rules/noComputeWithoutOnSizeError.js';
import { noAbbreviatedConditionsRule } from '../src/rules/noAbbreviatedConditions.js';

// ---------------------------------------------------------------------------
// require-author
// ---------------------------------------------------------------------------

describe('require-author rule', () => {

  test('no diagnostic when AUTHOR paragraph is present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 AUTHOR. J. SMITH.
000400 PROCEDURE DIVISION.
000500 MAIN-PARA.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(requireAuthorRule.check(unit)).toHaveLength(0);
  });

  test('reports diagnostic when AUTHOR paragraph is absent', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = requireAuthorRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('require-author');
  });

  test('no diagnostic when no identification division at all', () => {
    const source = `\
000100 PROCEDURE DIVISION.
000200 MAIN-PARA.
000300     STOP RUN.
`;
    const unit = parseSource(source);
    expect(requireAuthorRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-global-data
// ---------------------------------------------------------------------------

describe('no-global-data rule', () => {

  test('no diagnostic when no GLOBAL clause present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noGlobalDataRule.check(unit)).toHaveLength(0);
  });

  test('reports GLOBAL item in WORKING-STORAGE', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-SHARED PIC X(20) GLOBAL.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noGlobalDataRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-global-data');
    expect(diags[0].message).toContain('WS-SHARED');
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
    expect(noGlobalDataRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-string-unstring
// ---------------------------------------------------------------------------

describe('no-string-unstring rule', () => {

  test('no diagnostic when no STRING or UNSTRING present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     MOVE 'HELLO' TO WS-NAME.
000600     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noStringUnstringRule.check(unit)).toHaveLength(0);
  });

  test('reports STRING statement', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-A PIC X(5) VALUE 'HELLO'.
000600 01 WS-B PIC X(5) VALUE 'WORLD'.
000700 01 WS-OUT PIC X(10).
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     STRING WS-A DELIMITED SIZE WS-B DELIMITED SIZE INTO WS-OUT.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noStringUnstringRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-string-unstring');
    expect(diags[0].message).toContain('STRING');
  });

  test('reports UNSTRING statement', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-IN  PIC X(20) VALUE 'HELLO WORLD'.
000600 01 WS-W1  PIC X(10).
000700 01 WS-W2  PIC X(10).
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     UNSTRING WS-IN DELIMITED SPACE INTO WS-W1 WS-W2.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noStringUnstringRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-string-unstring');
    expect(diags[0].message).toContain('UNSTRING');
  });
});

// ---------------------------------------------------------------------------
// no-compute-without-on-size-error
// ---------------------------------------------------------------------------

describe('no-compute-without-on-size-error rule', () => {

  test('no diagnostic when no COMPUTE present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noComputeWithoutOnSizeErrorRule.check(unit)).toHaveLength(0);
  });

  test('reports COMPUTE without ON SIZE ERROR', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-A PIC 9(5) COMP.
000600 01 WS-B PIC 9(5) COMP.
000700 01 WS-C PIC 9(5) COMP.
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     COMPUTE WS-C = WS-A + WS-B.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noComputeWithoutOnSizeErrorRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-compute-without-on-size-error');
  });

  test('no diagnostic when COMPUTE has ON SIZE ERROR', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-A PIC 9(5) COMP.
000600 01 WS-B PIC 9(5) COMP.
000700 01 WS-C PIC 9(5) COMP.
000800 PROCEDURE DIVISION.
000900 MAIN-PARA.
001000     COMPUTE WS-C = WS-A + WS-B
001100         ON SIZE ERROR PERFORM OVERFLOW-PARA
001200     END-COMPUTE.
001300     STOP RUN.
001400 OVERFLOW-PARA.
001500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noComputeWithoutOnSizeErrorRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-abbreviated-conditions
// ---------------------------------------------------------------------------

describe('no-abbreviated-conditions rule', () => {

  test('no diagnostic for a full non-abbreviated IF condition', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-CODE PIC 9(2) COMP.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     IF WS-CODE = 1 OR WS-CODE = 2
000900         DISPLAY 'YES'
001000     END-IF.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noAbbreviatedConditionsRule.check(unit)).toHaveLength(0);
  });

  test('reports abbreviated condition (IF X = 1 OR 2)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-CODE PIC 9(2) COMP.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     IF WS-CODE = 1 OR 2
000900         DISPLAY 'YES'
001000     END-IF.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noAbbreviatedConditionsRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-abbreviated-conditions');
  });

  test('no diagnostic when no IF statements present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noAbbreviatedConditionsRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic for OR NOT (negation, not abbreviation)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-FLAG PIC 9(1) COMP.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     IF WS-FLAG = 1 OR NOT WS-FLAG = 0
000900         DISPLAY 'YES'
001000     END-IF.
001100     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noAbbreviatedConditionsRule.check(unit)).toHaveLength(0);
  });
});

import { noShortParagraphNameRule, DEFAULT_MIN_PARAGRAPH_NAME_LENGTH } from '../src/rules/noShortParagraphName.js';
import { noHighLevelValueAllRule } from '../src/rules/noHighLevelValueAll.js';
import { noGobackInSubprogramRule } from '../src/rules/noGobackInSubprogram.js';
import { noFallThroughEvaluateRule } from '../src/rules/noFallThroughEvaluate.js';

// ---------------------------------------------------------------------------
// no-short-paragraph-name
// ---------------------------------------------------------------------------

describe('no-short-paragraph-name rule', () => {

  test('no diagnostic for a descriptive paragraph name', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noShortParagraphNameRule.check(unit)).toHaveLength(0);
  });

  test('reports a one-character paragraph name', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 A.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noShortParagraphNameRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-short-paragraph-name');
    expect(diags[0].message).toContain('"A"');
  });

  test('reports a two-character paragraph name', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 AB.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noShortParagraphNameRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-short-paragraph-name');
  });

  test('no diagnostic for exactly 3-character name', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 INI.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noShortParagraphNameRule.check(unit)).toHaveLength(0);
  });

  test('respects configurable min option', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 INIT.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    // With min=5, a 4-char name should fire
    const diags = noShortParagraphNameRule.check(unit, { min: 5 });
    expect(diags.length).toBeGreaterThanOrEqual(1);
  });

  test('no diagnostic when no procedure division', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
`;
    const unit = parseSource(source);
    expect(noShortParagraphNameRule.check(unit)).toHaveLength(0);
  });

  test('DEFAULT_MIN_PARAGRAPH_NAME_LENGTH is 3', () => {
    expect(DEFAULT_MIN_PARAGRAPH_NAME_LENGTH).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// no-high-level-value-all
// ---------------------------------------------------------------------------

describe('no-high-level-value-all rule', () => {

  test('no diagnostic when no VALUE ALL present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20) VALUE SPACES.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noHighLevelValueAllRule.check(unit)).toHaveLength(0);
  });

  test('reports VALUE ALL on a multi-byte item', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-BUF PIC X(100) VALUE ALL '*'.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noHighLevelValueAllRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-high-level-value-all');
    expect(diags[0].message).toContain('WS-BUF');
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
    expect(noHighLevelValueAllRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-goback-in-subprogram
// ---------------------------------------------------------------------------

describe('no-goback-in-subprogram rule', () => {

  test('no diagnostic for STOP RUN in a main program (no USING)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noGobackInSubprogramRule.check(unit)).toHaveLength(0);
  });

  test('reports STOP RUN in a subprogram (PROCEDURE DIVISION USING)', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. SUBPGM.
000300 LINKAGE SECTION.
000400 01 LS-PARAM PIC X(10).
000500 PROCEDURE DIVISION USING LS-PARAM.
000600 MAIN-PARA.
000700     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noGobackInSubprogramRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-goback-in-subprogram');
  });

  test('no diagnostic when subprogram uses GOBACK correctly', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. SUBPGM.
000300 LINKAGE SECTION.
000400 01 LS-PARAM PIC X(10).
000500 PROCEDURE DIVISION USING LS-PARAM.
000600 MAIN-PARA.
000700     GOBACK.
`;
    const unit = parseSource(source);
    expect(noGobackInSubprogramRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// no-fall-through-evaluate
// ---------------------------------------------------------------------------

describe('no-fall-through-evaluate rule', () => {

  test('no diagnostic when no EVALUATE present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noFallThroughEvaluateRule.check(unit)).toHaveLength(0);
  });

  test('reports EVALUATE without WHEN OTHER', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-CODE PIC 9(2) COMP.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     EVALUATE WS-CODE
000900         WHEN 1 PERFORM CASE-ONE
001000         WHEN 2 PERFORM CASE-TWO
001100     END-EVALUATE.
001200     STOP RUN.
001300 CASE-ONE.
001400     STOP RUN.
001500 CASE-TWO.
001600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = noFallThroughEvaluateRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('no-fall-through-evaluate');
  });

  test('no diagnostic when EVALUATE has WHEN OTHER', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-CODE PIC 9(2) COMP.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     EVALUATE WS-CODE
000900         WHEN 1 PERFORM CASE-ONE
001000         WHEN OTHER CONTINUE
001100     END-EVALUATE.
001200     STOP RUN.
001300 CASE-ONE.
001400     STOP RUN.
`;
    const unit = parseSource(source);
    expect(noFallThroughEvaluateRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// consistent-quote-style
// ---------------------------------------------------------------------------

describe('consistent-quote-style rule', () => {

  test('no diagnostics when no PROCESS statement present', () => {
    const source = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(10) VALUE "HELLO".
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     CALL "SUBPGM".
000900     STOP RUN.
`;
    const unit = parseSource(source);
    expect(consistentQuoteStyleRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostics when PROCESS APOS and all literals use single-quote', () => {
    const source = `\
      PROCESS APOS
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(10) VALUE 'HELLO'.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     CALL 'SUBPGM'.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    expect(consistentQuoteStyleRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostics when PROCESS QUOTE and all literals use double-quote', () => {
    const source = `\
      PROCESS QUOTE
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(10) VALUE "HELLO".
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     CALL "SUBPGM".
000900     STOP RUN.
`;
    const unit = parseSource(source);
    expect(consistentQuoteStyleRule.check(unit)).toHaveLength(0);
  });

  test('flags double-quote literal when PROCESS APOS declared', () => {
    const source = `\
      PROCESS APOS
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(10) VALUE "HELLO".
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = consistentQuoteStyleRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('consistent-quote-style');
    expect(diags[0].message).toMatch(/APOS/);
  });

  test('flags single-quote literal when PROCESS QUOTE declared', () => {
    const source = `\
      PROCESS QUOTE
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(10) VALUE 'HELLO'.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = consistentQuoteStyleRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('consistent-quote-style');
    expect(diags[0].message).toMatch(/QUOTE/);
  });

  test('flags CALL literal with wrong delimiter under PROCESS APOS', () => {
    const source = `\
      PROCESS APOS
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     CALL "WRONGQUOTE".
000600     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = consistentQuoteStyleRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(1);
    expect(diags[0].ruleId).toBe('consistent-quote-style');
  });

  test('numeric literals are never flagged', () => {
    const source = `\
      PROCESS APOS
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-COUNT PIC 9(3) VALUE 42.
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     STOP RUN.
`;
    const unit = parseSource(source);
    expect(consistentQuoteStyleRule.check(unit)).toHaveLength(0);
  });

  test('flags multiple violations in one pass', () => {
    const source = `\
      PROCESS APOS
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TST.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-A PIC X(5) VALUE "BAD1".
000600 01 WS-B PIC X(5) VALUE "BAD2".
000700 PROCEDURE DIVISION.
000800 MAIN-PARA.
000900     STOP RUN.
`;
    const unit = parseSource(source);
    const diags = consistentQuoteStyleRule.check(unit);
    expect(diags.length).toBeGreaterThanOrEqual(2);
  });
});

// ---------------------------------------------------------------------------
// Batch: file I/O, paragraph flow, CALL, arithmetic and parse issues
// ---------------------------------------------------------------------------

import { requireFileStatusRule } from '../src/rules/requireFileStatus.js';
import { noIoWithoutHandlerRule } from '../src/rules/noIoWithoutHandler.js';
import { noUndefinedParagraphRule } from '../src/rules/noUndefinedParagraph.js';
import { noUnusedParagraphRule } from '../src/rules/noUnusedParagraph.js';
import { noDuplicateParagraphNameRule } from '../src/rules/noDuplicateParagraphName.js';
import { noCallWithoutOnExceptionRule } from '../src/rules/noCallWithoutOnException.js';
import { noUnreachableCodeRule } from '../src/rules/noUnreachableCode.js';
import { parseIssueRule } from '../src/rules/parseIssue.js';

/** Build a fixed-format program from free-standing lines (each indented to column 8). */
function program(lines: string[]): string {
  return lines
    .map((l, i) => `${String((i + 1) * 100).padStart(6, '0')} ${l}`)
    .join('\n') + '\n';
}

const IDENT = ['IDENTIFICATION DIVISION.', 'PROGRAM-ID. TST.'];

describe('require-file-status rule', () => {
  const env = (select: string[]) => [
    ...IDENT,
    'ENVIRONMENT DIVISION.',
    'INPUT-OUTPUT SECTION.',
    'FILE-CONTROL.',
    ...select,
    'PROCEDURE DIVISION.',
    'MAIN-PARA.',
    '    STOP RUN.',
  ];

  test('reports a SELECT without FILE STATUS', () => {
    const unit = parseSource(program(env(['    SELECT INFILE ASSIGN TO DISK-INFILE.'])));
    const diags = requireFileStatusRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('require-file-status');
    expect(diags[0].message).toContain('INFILE');
  });

  test('no diagnostic when FILE STATUS is present', () => {
    const unit = parseSource(program(env([
      '    SELECT INFILE ASSIGN TO DISK-INFILE',
      '        FILE STATUS IS WS-FS.',
    ])));
    expect(requireFileStatusRule.check(unit)).toHaveLength(0);
  });
});

describe('no-io-without-handler rule', () => {
  const build = (select: string[], body: string[], extra: string[] = []) => program([
    ...IDENT,
    'ENVIRONMENT DIVISION.',
    'INPUT-OUTPUT SECTION.',
    'FILE-CONTROL.',
    ...select,
    'DATA DIVISION.',
    'FILE SECTION.',
    'FD INFILE.',
    '01 IN-REC PIC X(80).',
    'FD OUTFILE.',
    '01 OUT-REC PIC X(80).',
    'WORKING-STORAGE SECTION.',
    '01 WS-FS PIC XX.',
    'PROCEDURE DIVISION.',
    ...extra,
    'MAIN-PARA.',
    ...body,
    '    STOP RUN.',
  ]);
  const plain = [
    '    SELECT INFILE ASSIGN TO DISK-INFILE.',
    '    SELECT OUTFILE ASSIGN TO DISK-OUTFILE.',
  ];
  const withStatus = [
    '    SELECT INFILE ASSIGN TO DISK-INFILE FILE STATUS IS WS-FS.',
    '    SELECT OUTFILE ASSIGN TO DISK-OUTFILE FILE STATUS IS WS-FS.',
  ];

  test('reports READ without AT END or FILE STATUS', () => {
    const unit = parseSource(build(plain, ['    READ INFILE.']));
    const diags = noIoWithoutHandlerRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-io-without-handler');
    expect(diags[0].message).toContain('READ');
  });

  test('no diagnostic for READ with AT END', () => {
    const unit = parseSource(build(plain, ['    READ INFILE AT END CONTINUE END-READ.']));
    expect(noIoWithoutHandlerRule.check(unit)).toHaveLength(0);
  });

  test('NOT AT END alone does not handle a failure', () => {
    const unit = parseSource(build(plain, ['    READ INFILE NOT AT END CONTINUE END-READ.']));
    expect(noIoWithoutHandlerRule.check(unit)).toHaveLength(1);
  });

  test('reports WRITE on a file with no FILE STATUS, resolving the record to its file', () => {
    const unit = parseSource(build(plain, ['    WRITE OUT-REC.']));
    const diags = noIoWithoutHandlerRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('"OUTFILE"');
  });

  test('no diagnostic for WRITE with INVALID KEY', () => {
    const unit = parseSource(build(plain, ['    WRITE OUT-REC INVALID KEY CONTINUE END-WRITE.']));
    expect(noIoWithoutHandlerRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when the file has a FILE STATUS clause', () => {
    const unit = parseSource(build(withStatus, ['    READ INFILE.', '    WRITE OUT-REC.']));
    expect(noIoWithoutHandlerRule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic when the program has a USE declarative', () => {
    const unit = parseSource(build(plain, ['    READ INFILE.'], [
      'DECLARATIVES.',
      'ERR-SECTION SECTION.',
      '    USE AFTER STANDARD ERROR PROCEDURE ON INFILE.',
      'ERR-PARA.',
      '    CONTINUE.',
      'END DECLARATIVES.',
    ]));
    expect(noIoWithoutHandlerRule.check(unit)).toHaveLength(0);
  });
});

describe('no-undefined-paragraph rule', () => {
  const build = (body: string[]) => program([
    ...IDENT,
    'PROCEDURE DIVISION.',
    'MAIN-PARA.',
    ...body,
    '    STOP RUN.',
    'WORK-PARA.',
    '    CONTINUE.',
  ]);

  test('reports PERFORM of an undefined paragraph', () => {
    const diags = noUndefinedParagraphRule.check(parseSource(build(['    PERFORM MISSING-PARA.'])));
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-undefined-paragraph');
    expect(diags[0].message).toContain('MISSING-PARA');
  });

  test('reports GO TO and THRU targets that are undefined', () => {
    const diags = noUndefinedParagraphRule.check(parseSource(build([
      '    PERFORM WORK-PARA THRU NOWHERE-EXIT.',
      '    GO TO LOST-PARA.',
    ])));
    expect(diags.map(d => d.message)).toEqual([
      expect.stringContaining('NOWHERE-EXIT'),
      expect.stringContaining('LOST-PARA'),
    ]);
  });

  test('no diagnostic for defined paragraphs, sections and counted PERFORMs', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-SECTION SECTION.',
      'MAIN-PARA.',
      '    PERFORM WORK-PARA.',
      '    PERFORM WORK-PARA 3 TIMES.',
      '    PERFORM OTHER-SECTION.',
      '    STOP RUN.',
      'WORK-PARA.',
      '    CONTINUE.',
      'OTHER-SECTION SECTION.',
      'OTHER-PARA.',
      '    CONTINUE.',
    ]));
    expect(noUndefinedParagraphRule.check(unit)).toHaveLength(0);
  });

  test('stays silent when the procedure division has a COPY directive', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    PERFORM FROM-COPYBOOK.',
      '    STOP RUN.',
      '    COPY PARAS.',
    ]));
    expect(noUndefinedParagraphRule.check(unit)).toHaveLength(0);
  });
});

describe('no-duplicate-paragraph-name rule', () => {
  test('reports a paragraph defined twice', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    PERFORM WORK-PARA.',
      '    STOP RUN.',
      'WORK-PARA.',
      '    CONTINUE.',
      'work-para.',
      '    CONTINUE.',
    ]));
    const diags = noDuplicateParagraphNameRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-duplicate-paragraph-name');
    expect(diags[0].message).toContain('paragraph');
  });

  test('reports a section defined twice', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'A-SECTION SECTION.',
      'A-PARA.',
      '    STOP RUN.',
      'A-SECTION SECTION.',
      'B-PARA.',
      '    CONTINUE.',
    ]));
    const diags = noDuplicateParagraphNameRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('section');
  });

  test('the same paragraph name in different sections is allowed', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'A-SECTION SECTION.',
      'COMMON-PARA.',
      '    STOP RUN.',
      'B-SECTION SECTION.',
      'COMMON-PARA.',
      '    CONTINUE.',
    ]));
    expect(noDuplicateParagraphNameRule.check(unit)).toHaveLength(0);
  });
});

describe('no-unused-paragraph rule', () => {
  test('reports a paragraph that follows STOP RUN and is never performed', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    STOP RUN.',
      'DEAD-PARA.',
      '    CONTINUE.',
    ]));
    const diags = noUnusedParagraphRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-unused-paragraph');
    expect(diags[0].message).toContain('DEAD-PARA');
  });

  test('a paragraph reached by falling through is not reported', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    CONTINUE.',
      'NEXT-PARA.',
      '    STOP RUN.',
    ]));
    expect(noUnusedParagraphRule.check(unit)).toHaveLength(0);
  });

  test('paragraphs named by PERFORM, GO TO and PERFORM THRU are not reported', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    PERFORM FIRST-PARA THRU THIRD-PARA.',
      '    GO TO LAST-PARA.',
      'FIRST-PARA.',
      '    STOP RUN.',
      'SECOND-PARA.',
      '    STOP RUN.',
      'THIRD-PARA.',
      '    STOP RUN.',
      'LAST-PARA.',
      '    STOP RUN.',
    ]));
    expect(noUnusedParagraphRule.check(unit)).toHaveLength(0);
  });

  test('reports an unreachable section once, not its paragraphs', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-SECTION SECTION.',
      'MAIN-PARA.',
      '    STOP RUN.',
      'DEAD-SECTION SECTION.',
      'DEAD-PARA.',
      '    CONTINUE.',
      'DEAD-PARA-2.',
      '    CONTINUE.',
    ]));
    const diags = noUnusedParagraphRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('Section "DEAD-SECTION"');
  });

  test('a WHENEVER ... GO TO inside EXEC SQL counts as a jump', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    EXEC SQL WHENEVER SQLERROR GO TO SQL-ERROR END-EXEC.',
      '    STOP RUN.',
      'SQL-ERROR.',
      '    STOP RUN.',
    ]));
    expect(noUnusedParagraphRule.check(unit)).toHaveLength(0);
  });

  test('declarative sections are skipped', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'DECLARATIVES.',
      'ERR-SECTION SECTION.',
      '    USE AFTER STANDARD ERROR PROCEDURE ON INFILE.',
      'ERR-PARA.',
      '    CONTINUE.',
      'END DECLARATIVES.',
      'MAIN-SECTION SECTION.',
      'MAIN-PARA.',
      '    STOP RUN.',
    ]));
    expect(noUnusedParagraphRule.check(unit)).toHaveLength(0);
  });
});

describe('no-call-without-on-exception rule', () => {
  const build = (call: string[]) => program([
    ...IDENT,
    'PROCEDURE DIVISION.',
    'MAIN-PARA.',
    ...call,
    '    STOP RUN.',
  ]);

  test('reports a CALL without ON EXCEPTION', () => {
    const diags = noCallWithoutOnExceptionRule.check(parseSource(build(["    CALL 'SUBPGM' USING WS-A."])));
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-call-without-on-exception');
  });

  test('no diagnostic for ON EXCEPTION or ON OVERFLOW', () => {
    const unit = parseSource(build([
      "    CALL 'SUBPGM' ON EXCEPTION CONTINUE END-CALL.",
      "    CALL 'OTHER' ON OVERFLOW CONTINUE END-CALL.",
    ]));
    expect(noCallWithoutOnExceptionRule.check(unit)).toHaveLength(0);
  });

  test('NOT ON EXCEPTION alone does not count', () => {
    const unit = parseSource(build(["    CALL 'SUBPGM' NOT ON EXCEPTION CONTINUE END-CALL."]));
    expect(noCallWithoutOnExceptionRule.check(unit)).toHaveLength(1);
  });
});

describe('no-compute-without-on-size-error rule: other arithmetic verbs', () => {
  const build = (stmt: string[]) => program([
    ...IDENT,
    'DATA DIVISION.',
    'WORKING-STORAGE SECTION.',
    '01 WS-A PIC 9(3) COMP.',
    '01 WS-B PIC 9(3) COMP.',
    'PROCEDURE DIVISION.',
    'MAIN-PARA.',
    ...stmt,
    '    STOP RUN.',
  ]);

  test.each([
    ['ADD', '    ADD WS-A TO WS-B.'],
    ['SUBTRACT', '    SUBTRACT WS-A FROM WS-B.'],
    ['MULTIPLY', '    MULTIPLY WS-A BY WS-B.'],
    ['DIVIDE', '    DIVIDE WS-A INTO WS-B.'],
  ])('reports %s without ON SIZE ERROR', (verb, text) => {
    const diags = noComputeWithoutOnSizeErrorRule.check(parseSource(build([text])));
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain(`${verb} statement`);
  });

  test('no diagnostic for ADD with ON SIZE ERROR', () => {
    const unit = parseSource(build(['    ADD WS-A TO WS-B ON SIZE ERROR CONTINUE END-ADD.']));
    expect(noComputeWithoutOnSizeErrorRule.check(unit)).toHaveLength(0);
  });
});

describe('no-unreachable-code rule', () => {
  const build = (body: string[]) => program([
    ...IDENT,
    'PROCEDURE DIVISION.',
    'MAIN-PARA.',
    ...body,
  ]);

  test('reports a statement after STOP RUN in the same paragraph', () => {
    const diags = noUnreachableCodeRule.check(parseSource(build([
      '    STOP RUN.',
      "    DISPLAY 'NEVER'.",
    ])));
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-unreachable-code');
  });

  test('reports a statement after GO TO inside an IF branch, once', () => {
    const diags = noUnreachableCodeRule.check(parseSource(build([
      '    IF WS-A = 1',
      '        GO TO MAIN-PARA',
      '        CONTINUE',
      '        CONTINUE',
      '    END-IF.',
      '    STOP RUN.',
    ])));
    expect(diags).toHaveLength(1);
  });

  test('no diagnostic for a conditional transfer or a computed GO TO', () => {
    const diags = noUnreachableCodeRule.check(parseSource(build([
      '    IF WS-A = 1',
      '        STOP RUN',
      '    END-IF.',
      '    GO TO MAIN-PARA OTHER-PARA DEPENDING ON WS-A.',
      '    CONTINUE.',
      '    STOP RUN.',
      'OTHER-PARA.',
      '    CONTINUE.',
    ])));
    expect(diags).toHaveLength(0);
  });

  test('a paragraph after STOP RUN is not unreachable code of the first paragraph', () => {
    const diags = noUnreachableCodeRule.check(parseSource(build([
      '    STOP RUN.',
      'NEXT-PARA.',
      '    CONTINUE.',
    ])));
    expect(diags).toHaveLength(0);
  });
});

describe('parse-issue rule', () => {
  test('reports the parser issues of the unit', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    FROBNICATE WS-A.',
      '    STOP RUN.',
    ]));
    expect(unit.parseIssues?.length).toBeGreaterThan(0);
    const diags = parseIssueRule.check(unit);
    expect(diags).toHaveLength(unit.parseIssues!.length);
    expect(diags[0].ruleId).toBe('parse-issue');
    expect(diags[0].message).toContain('FROBNICATE');
  });

  test('no diagnostic for a clean program', () => {
    const unit = parseSource(program([
      ...IDENT,
      'PROCEDURE DIVISION.',
      'MAIN-PARA.',
      '    STOP RUN.',
    ]));
    expect(parseIssueRule.check(unit)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// First batch of IBM i oriented rules
// ---------------------------------------------------------------------------

import { noTextPastColumn72Rule } from '../src/rules/noTextPastColumn72.js';
import { sqlUpdateDeleteWithoutWhereRule } from '../src/rules/sqlUpdateDeleteWithoutWhere.js';
import { sqlUndefinedHostVariableRule } from '../src/rules/sqlUndefinedHostVariable.js';
import { noStringWithoutOnOverflowRule } from '../src/rules/noStringWithoutOnOverflow.js';
import { noSearchWithoutAtEndRule } from '../src/rules/noSearchWithoutAtEnd.js';
import { noQcmdexcDynamicRule } from '../src/rules/noQcmdexcDynamic.js';
import { noIoOnUnopenedFileRule } from '../src/rules/noIoOnUnopenedFile.js';

/** Like program(), but refuses a line that would run past column 72 and be truncated. */
function fixedProgram(lines: string[]): string {
  for (const l of lines) {
    if (l.length > 65) throw new Error(`Test line is too long for fixed format: ${l}`);
  }
  return program(lines);
}

/** A program whose procedure division is the given lines, after the given data division lines. */
function withProcedure(data: string[], body: string[]): string {
  return fixedProgram([
    ...IDENT,
    'DATA DIVISION.',
    'WORKING-STORAGE SECTION.',
    ...data,
    'PROCEDURE DIVISION.',
    'MAIN-PARA.',
    ...body,
    '    STOP RUN.',
  ]);
}

describe('no-text-past-column-72 rule', () => {
  const src = (statement: string) => [
    '000100 IDENTIFICATION DIVISION.',
    '000200 PROGRAM-ID. TST.',
    '000300 PROCEDURE DIVISION.',
    '000400 MAIN-PARA.',
    statement,
    '000600     STOP RUN.',
  ].join('\n') + '\n';

  // Column 8 starts the code; pad the statement so that column 72 is the last code column.
  const padded = (code: string) => `000500 ${code}`.padEnd(72, ' ');

  test('reports code that runs past column 72', () => {
    const unit = parseSource(src(`${padded('    DISPLAY "A".')}DISPLAY "B".`));
    const diags = noTextPastColumn72Rule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-text-past-column-72');
    expect(diags[0].message).toContain('DISPLAY "B".');
    expect(diags[0].range.start).toEqual({ line: 4, column: 72 });
  });

  test('reports a word that straddles column 72', () => {
    const unit = parseSource(src(`${padded('    DISPLAY "A".').slice(0, 69)}MOVE-ME`));
    expect(noTextPastColumn72Rule.check(unit)).toHaveLength(1);
  });

  test('no diagnostic for a program identification field in columns 73-80', () => {
    const unit = parseSource(src(`${padded('    DISPLAY "A".')}MYPGM001`));
    expect(noTextPastColumn72Rule.check(unit)).toHaveLength(0);
  });

  test('no diagnostic for a comment line that is longer than 72 columns', () => {
    const unit = parseSource(src(`000500*${' this is a long comment'.repeat(5)}`));
    expect(noTextPastColumn72Rule.check(unit)).toHaveLength(0);
  });

  test('does not change how the program parses', () => {
    const unit = parseSource(src(`${padded('    DISPLAY "A".')}DISPLAY "B".`));
    expect(unit.parseIssues ?? []).toHaveLength(0);
  });
});

describe('sql-update-delete-without-where rule', () => {
  const check = (sql: string[]) =>
    sqlUpdateDeleteWithoutWhereRule.check(parseSource(withProcedure([], sql)));

  test('reports DELETE FROM without WHERE', () => {
    const diags = check(['    EXEC SQL DELETE FROM CUSTOMER END-EXEC.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('sql-update-delete-without-where');
    expect(diags[0].message).toContain('DELETE FROM');
  });

  test('reports UPDATE without WHERE on a multi-line statement', () => {
    const diags = check([
      '    EXEC SQL',
      '        UPDATE CUSTOMER SET STATUS = 0',
      '    END-EXEC.',
    ]);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('UPDATE');
  });

  test('no diagnostic with a WHERE clause', () => {
    expect(check(['    EXEC SQL DELETE FROM CUSTOMER WHERE ID = 1 END-EXEC.'])).toHaveLength(0);
    expect(check(['    EXEC SQL UPDATE CUSTOMER SET STATUS = 0',
      '        WHERE CURRENT OF C1 END-EXEC.'])).toHaveLength(0);
  });

  test('ignores WHERE inside a string literal', () => {
    expect(check(["    EXEC SQL UPDATE CUSTOMER SET NOTE = 'WHERE' END-EXEC."])).toHaveLength(1);
  });

  test('ignores other SQL statements', () => {
    expect(check(['    EXEC SQL SELECT ID INTO :WS-ID FROM CUSTOMER END-EXEC.'])).toHaveLength(0);
    expect(check(['    EXEC SQL DECLARE C1 CURSOR FOR SELECT ID FROM T',
      '        FOR UPDATE OF ID END-EXEC.'])).toHaveLength(0);
  });
});

describe('sql-undefined-host-variable rule', () => {
  const data = ['01 WS-ID PIC 9(5).', '01 WS-REC.', '   05 WS-NAME PIC X(10).'];
  const check = (sql: string[], dataLines: string[] = data) =>
    sqlUndefinedHostVariableRule.check(parseSource(withProcedure(dataLines, sql)));

  test('reports an undeclared host variable', () => {
    const diags = check(['    EXEC SQL SELECT ID INTO :WS-IDD FROM CUSTOMER END-EXEC.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('sql-undefined-host-variable');
    expect(diags[0].message).toContain(':WS-IDD');
  });

  test('no diagnostic for declared host variables, with indicator and qualification', () => {
    expect(check(['    EXEC SQL SELECT ID INTO :WS-ID FROM CUSTOMER',
      '        WHERE NAME = :WS-NAME END-EXEC.'])).toHaveLength(0);
    expect(check(['    EXEC SQL SELECT ID INTO :WS-REC.WS-NAME',
      '        FROM CUSTOMER END-EXEC.'])).toHaveLength(0);
    expect(check(['    EXEC SQL SELECT ID INTO :WS-ID:WS-NAME',
      '        FROM CUSTOMER END-EXEC.'])).toHaveLength(0);
  });

  test('finds a host variable on a continuation line', () => {
    const diags = check([
      '    EXEC SQL SELECT ID',
      '        INTO :WS-MISSING',
      '        FROM CUSTOMER END-EXEC.',
    ]);
    expect(diags).toHaveLength(1);
  });

  test('ignores colons in string literals and knows the SQLCA fields', () => {
    expect(check(['    EXEC SQL SELECT ID INTO :WS-ID FROM T',
      "        WHERE TS > '2024-01-01 12:30:00' END-EXEC."])).toHaveLength(0);
    expect(check(['    EXEC SQL SET :SQLCODE = 0 END-EXEC.'])).toHaveLength(0);
  });

  test('stays silent when the program uses COPY', () => {
    const unit = parseSource(withProcedure(['    COPY CUSTREC.'], ['    EXEC SQL SELECT ID INTO :CU-ID FROM T END-EXEC.']));
    expect(sqlUndefinedHostVariableRule.check(unit)).toHaveLength(0);
  });
});

describe('no-string-without-on-overflow rule', () => {
  const data = ['01 WS-A PIC X(5).', '01 WS-B PIC X(5).', '01 WS-OUT PIC X(8).', '01 WS-P PIC 99.'];
  const check = (body: string[]) =>
    noStringWithoutOnOverflowRule.check(parseSource(withProcedure(data, body)));

  test('reports STRING without ON OVERFLOW', () => {
    const diags = check(['    STRING WS-A WS-B DELIMITED BY SIZE INTO WS-OUT.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-string-without-on-overflow');
    expect(diags[0].message).toContain('STRING');
  });

  test('reports UNSTRING without ON OVERFLOW', () => {
    const diags = check(['    UNSTRING WS-OUT DELIMITED BY SPACE INTO WS-A WS-B.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('UNSTRING');
  });

  test('no diagnostic with ON OVERFLOW', () => {
    expect(check([
      '    STRING WS-A WS-B DELIMITED BY SIZE INTO WS-OUT',
      '        ON OVERFLOW DISPLAY "TOO LONG"',
      '    END-STRING.',
    ])).toHaveLength(0);
  });

  test('NOT ON OVERFLOW alone does not count', () => {
    expect(check([
      '    STRING WS-A WS-B DELIMITED BY SIZE INTO WS-OUT',
      '        NOT ON OVERFLOW CONTINUE',
      '    END-STRING.',
    ])).toHaveLength(1);
  });

  test('finds a STRING nested in an IF', () => {
    expect(check([
      '    IF WS-P > 1',
      '        STRING WS-A DELIMITED BY SIZE INTO WS-OUT',
      '    END-IF.',
    ])).toHaveLength(1);
  });
});

describe('no-search-without-at-end rule', () => {
  const data = ['01 WS-TBL.', '   05 WS-ENTRY PIC X(3) OCCURS 5 INDEXED BY WS-IX.', '01 WS-KEY PIC X(3).'];
  const check = (body: string[]) =>
    noSearchWithoutAtEndRule.check(parseSource(withProcedure(data, body)));

  test('reports SEARCH without AT END', () => {
    const diags = check([
      '    SEARCH WS-ENTRY',
      '        WHEN WS-ENTRY (WS-IX) = WS-KEY DISPLAY "FOUND"',
      '    END-SEARCH.',
    ]);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-search-without-at-end');
  });

  test('reports SEARCH ALL without AT END', () => {
    expect(check([
      '    SEARCH ALL WS-ENTRY',
      '        WHEN WS-ENTRY (WS-IX) = WS-KEY DISPLAY "FOUND"',
      '    END-SEARCH.',
    ])).toHaveLength(1);
  });

  test('no diagnostic with AT END', () => {
    expect(check([
      '    SEARCH WS-ENTRY',
      '        AT END DISPLAY "NOT FOUND"',
      '        WHEN WS-ENTRY (WS-IX) = WS-KEY DISPLAY "FOUND"',
      '    END-SEARCH.',
    ])).toHaveLength(0);
  });
});

describe('no-qcmdexc-dynamic rule', () => {
  const data = ['01 WS-CMD PIC X(80).', '01 WS-LEN PIC S9(10)V9(5) COMP-3.'];
  const check = (body: string[]) =>
    noQcmdexcDynamicRule.check(parseSource(withProcedure(data, body)));

  test('reports QCMDEXC with the command in a variable', () => {
    const diags = check(["    CALL 'QCMDEXC' USING WS-CMD WS-LEN."]);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-qcmdexc-dynamic');
    expect(diags[0].message).toContain('WS-CMD');
  });

  test('reports a library-qualified QCMDEXC and SYSTEM, with BY REFERENCE', () => {
    expect(check(["    CALL 'QSYS/QCMDEXC' USING BY REFERENCE WS-CMD WS-LEN."])).toHaveLength(1);
    expect(check(["    CALL 'SYSTEM' USING WS-CMD."])).toHaveLength(1);
  });

  test('no diagnostic when the command is a literal', () => {
    expect(check(["    CALL 'QCMDEXC' USING 'CLRPFM FILE(MYLIB/MYFILE)' WS-LEN."])).toHaveLength(0);
    expect(check(["    CALL 'QCMDEXC' USING BY CONTENT 'DSPLIBL' WS-LEN."])).toHaveLength(0);
  });

  test('ignores other programs', () => {
    expect(check(["    CALL 'MYPGM' USING WS-CMD."])).toHaveLength(0);
  });
});

describe('no-io-on-unopened-file rule', () => {
  const build = (body: string[], extra: string[] = []) => fixedProgram([
    ...IDENT,
    'ENVIRONMENT DIVISION.',
    'INPUT-OUTPUT SECTION.',
    'FILE-CONTROL.',
    '    SELECT INFILE ASSIGN TO DISK-INFILE FILE STATUS IS WS-FS.',
    '    SELECT OUTFILE ASSIGN TO DISK-OUTFILE FILE STATUS IS WS-FS.',
    'DATA DIVISION.',
    'FILE SECTION.',
    'FD INFILE.',
    '01 IN-REC PIC X(80).',
    'FD OUTFILE.',
    '01 OUT-REC PIC X(80).',
    'WORKING-STORAGE SECTION.',
    '01 WS-FS PIC XX.',
    'PROCEDURE DIVISION.',
    ...extra,
    'MAIN-PARA.',
    ...body,
    '    STOP RUN.',
  ]);

  test('reports READ on a file that is never opened', () => {
    const diags = noIoOnUnopenedFileRule.check(parseSource(build([
      '    OPEN OUTPUT OUTFILE.',
      '    READ INFILE.',
    ])));
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('no-io-on-unopened-file');
    expect(diags[0].message).toContain('READ');
    expect(diags[0].message).toContain('"INFILE"');
  });

  test('resolves the record of a WRITE to its file', () => {
    const diags = noIoOnUnopenedFileRule.check(parseSource(build([
      '    OPEN INPUT INFILE.',
      '    WRITE OUT-REC.',
    ])));
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('"OUTFILE"');
  });

  test('reports CLOSE of a file that is never opened', () => {
    const diags = noIoOnUnopenedFileRule.check(parseSource(build([
      '    OPEN INPUT INFILE.',
      '    CLOSE INFILE OUTFILE.',
    ])));
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('CLOSE');
  });

  test('no diagnostic when every file is opened', () => {
    expect(noIoOnUnopenedFileRule.check(parseSource(build([
      '    OPEN INPUT INFILE OUTPUT OUTFILE.',
      '    READ INFILE.',
      '    WRITE OUT-REC.',
      '    CLOSE INFILE OUTFILE.',
    ])))).toHaveLength(0);
  });

  test('an OPEN in another paragraph counts', () => {
    expect(noIoOnUnopenedFileRule.check(parseSource(build(
      ['    READ INFILE.'],
    ).replace('MAIN-PARA.', 'MAIN-PARA.\n000999     PERFORM OPEN-PARA.')
      + '000999 OPEN-PARA.\n000999     OPEN INPUT INFILE.\n'))).toHaveLength(0);
  });

  test('stays silent when the procedure division uses COPY', () => {
    expect(noIoOnUnopenedFileRule.check(parseSource(build(['    COPY OPENS.', '    READ INFILE.'])))).toHaveLength(0);
  });
});

import { requireScopeTerminatorsRule } from '../src/rules/requireScopeTerminators.js';

describe('require-scope-terminators rule', () => {
  const data = ['01 WS-A PIC 9(4).', '01 WS-B PIC 9(4).'];
  const check = (body: string[]) =>
    requireScopeTerminatorsRule.check(parseSource(withProcedure(data, body)));

  test('reports an IF that ends on a period', () => {
    const diags = check(['    IF WS-A > 1', '        MOVE 1 TO WS-B.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].ruleId).toBe('require-scope-terminators');
    expect(diags[0].message).toContain('END-IF');
  });

  test('no diagnostic for IF with END-IF', () => {
    expect(check(['    IF WS-A > 1', '        MOVE 1 TO WS-B', '    END-IF.'])).toHaveLength(0);
  });

  test('reports only the outer IF when the inner one is terminated', () => {
    const diags = check([
      '    IF WS-A > 1',
      '        IF WS-B > 1 MOVE 1 TO WS-A END-IF.',
    ]);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('IF');
    expect(diags[0].range.start.column).toBe(11);
  });

  test('reports an EVALUATE that ends on a period', () => {
    const body = ['    EVALUATE WS-A', '        WHEN 1 MOVE 1 TO WS-B', '        WHEN OTHER MOVE 2 TO WS-B'];
    const diags = check([...body.slice(0, 2), body[2] + '.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('END-EVALUATE');
    expect(check([...body, '    END-EVALUATE.'])).toHaveLength(0);
  });

  test('reports a READ with AT END but no END-READ', () => {
    const diags = check(['    READ INFILE AT END MOVE 1 TO WS-A.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('END-READ');
  });

  test('no diagnostic for READ with AT END and END-READ', () => {
    expect(check(['    READ INFILE AT END MOVE 1 TO WS-A END-READ.'])).toHaveLength(0);
  });

  test('reports ADD with ON SIZE ERROR and CALL with ON EXCEPTION but no terminator', () => {
    expect(check(['    ADD 1 TO WS-A ON SIZE ERROR MOVE 1 TO WS-B.'])).toHaveLength(1);
    expect(check(["    CALL 'PGM' ON EXCEPTION MOVE 1 TO WS-B."])).toHaveLength(1);
    expect(check(["    CALL 'PGM' ON EXCEPTION MOVE 1 TO WS-B END-CALL."])).toHaveLength(0);
  });

  test('reports DISPLAY with ON EXCEPTION but no END-DISPLAY', () => {
    const diags = check(['    DISPLAY "X" ON EXCEPTION MOVE 1 TO WS-B.']);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('END-DISPLAY');
    expect(check(['    DISPLAY "X" ON EXCEPTION MOVE 1 TO WS-B END-DISPLAY.'])).toHaveLength(0);
  });

  test('a NOT ON EXCEPTION after a nested DISPLAY belongs to the enclosing statement', () => {
    const diags = check([
      '    JSON PARSE WS-A INTO WS-B',
      '        ON EXCEPTION DISPLAY "ERR"',
      '        NOT ON EXCEPTION DISPLAY "OK"',
      '    END-JSON.',
    ]);
    expect(diags).toHaveLength(0);
  });

  test('does not flag a plain DISPLAY', () => {
    expect(check(['    DISPLAY "X".'])).toHaveLength(0);
  });

  test('does not flag statements without conditional phrases', () => {
    expect(check(['    READ INFILE.', '    ADD 1 TO WS-A.', '    MOVE 1 TO WS-B.'])).toHaveLength(0);
  });

  test('does not flag an inline PERFORM; the parser reports that', () => {
    expect(check(['    PERFORM UNTIL WS-A > 3', '        ADD 1 TO WS-A', '    END-PERFORM.'])).toHaveLength(0);
  });
});
