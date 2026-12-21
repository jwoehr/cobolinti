/**
 * Integration tests for the Linter orchestrator.
 */

import { Linter } from '../src/linter.js';
import { SourceFormat } from '../src/types.js';

const MINIMAL_PROGRAM = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. TESTPGM.
000300 DATA DIVISION.
000400 WORKING-STORAGE SECTION.
000500 01 WS-NAME PIC X(20).
000600 PROCEDURE DIVISION.
000700 MAIN-PARA.
000800     MOVE 'HELLO' TO WS-NAME.
000900     STOP RUN.
`;

const PROGRAM_WITH_ALTER = `\
000100 IDENTIFICATION DIVISION.
000200 PROGRAM-ID. ALTERPGM.
000300 PROCEDURE DIVISION.
000400 MAIN-PARA.
000500     ALTER PARA-A TO PROCEED TO PARA-B.
000600     STOP RUN.
`;

describe('Linter.lintSource', () => {

  test('returns a LintResult with file property', () => {
    const linter = new Linter({ defaultFormat: SourceFormat.Fixed });
    const result = linter.lintSource(MINIMAL_PROGRAM, 'test.cbl');
    expect(result.file).toBe('test.cbl');
    expect(Array.isArray(result.diagnostics)).toBe(true);
  });

  test('detects ALTER in program', () => {
    const linter = new Linter({ defaultFormat: SourceFormat.Fixed });
    const result = linter.lintSource(PROGRAM_WITH_ALTER, 'alter.cbl');
    const alterDiag = result.diagnostics.find(d => d.ruleId === 'no-alter');
    expect(alterDiag).toBeDefined();
  });

  test('diagnostics carry file property', () => {
    const linter = new Linter({ defaultFormat: SourceFormat.Fixed });
    const result = linter.lintSource(PROGRAM_WITH_ALTER, 'alter.cbl');
    for (const d of result.diagnostics) {
      expect(d.file).toBe('alter.cbl');
    }
  });

  test('rule can be disabled via config', () => {
    const linter = new Linter({
      defaultFormat: SourceFormat.Fixed,
      rules: { 'no-alter': { severity: 'off' } },
    });
    const result = linter.lintSource(PROGRAM_WITH_ALTER, 'alter.cbl');
    expect(result.diagnostics.find(d => d.ruleId === 'no-alter')).toBeUndefined();
  });

  test('rule severity can be overridden', () => {
    const linter = new Linter({
      defaultFormat: SourceFormat.Fixed,
      rules: { 'no-alter': { severity: 'error' } },
    });
    const result = linter.lintSource(PROGRAM_WITH_ALTER, 'alter.cbl');
    const d = result.diagnostics.find(d => d.ruleId === 'no-alter');
    expect(d?.severity).toBe('error');
  });

  test('clean program produces no errors', () => {
    const linter = new Linter({ defaultFormat: SourceFormat.Fixed });
    const result = linter.lintSource(MINIMAL_PROGRAM, 'clean.cbl');
    const errors = result.diagnostics.filter(d => d.severity === 'error');
    expect(errors).toHaveLength(0);
  });
});

describe('Linter.listRules', () => {

  test('returns all built-in rules', () => {
    const rules = Linter.listRules();
    expect(rules.length).toBeGreaterThanOrEqual(9);
    const ids = rules.map(r => r.id);
    expect(ids).toContain('no-alter');
    expect(ids).toContain('no-examine');
    expect(ids).toContain('no-level-77');
    expect(ids).toContain('no-unqualified-goto');
    expect(ids).toContain('no-unused-working-storage');
    expect(ids).toContain('paragraph-too-long');
    expect(ids).toContain('require-stop-run');
    expect(ids).toContain('sql-missing-sqlca');
    expect(ids).toContain('dynamic-call-literal');
  });

  test('paragraph-too-long options.max is respected via linter config', () => {
    // Build a source with 6 statements in one paragraph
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

    // With max=5 it should fire
    const linterFires = new Linter({
      defaultFormat: SourceFormat.Fixed,
      rules: { 'paragraph-too-long': { severity: 'warning', options: { max: 5 } } },
    });
    const resultFires = linterFires.lintSource(source, 'test.cbl');
    expect(resultFires.diagnostics.find(d => d.ruleId === 'paragraph-too-long')).toBeDefined();

    // With max=100 it should not fire
    const linterSilent = new Linter({
      defaultFormat: SourceFormat.Fixed,
      rules: { 'paragraph-too-long': { severity: 'info', options: { max: 100 } } },
    });
    const resultSilent = linterSilent.lintSource(source, 'test.cbl');
    expect(resultSilent.diagnostics.find(d => d.ruleId === 'paragraph-too-long')).toBeUndefined();
  });
});

describe('no-unused-working-storage', () => {

  test('group item referenced in DISPLAY without named paragraph is not flagged', () => {
    // Reproduces the false-positive: JSON-CLIENT-DATA is a level-01 group whose
    // sub-items have no names (FILLER), so the group name itself is the only
    // usable reference.  The procedure division has no named paragraphs — all
    // statements appear at the top level.  The rule must NOT fire for
    // JSON-CLIENT-DATA because it appears as an operand of DISPLAY.
    const source = `\
       IDENTIFICATION DIVISION.
         PROGRAM-ID. JPARSEZ.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 JSON-CLIENT-DATA.
        03 PIC X(02) value '{'.
        03 PIC X(01) value '}'.
       01 JSON-UTF8 PIC X(1000) value is all x'20'.
       PROCEDURE DIVISION.
           DISPLAY "JSON-CLIENT-DATA" JSON-CLIENT-DATA
           GOBACK.
       End program JPARSEZ.
`;
    const linter = new Linter({ defaultFormat: SourceFormat.Free });
    const result = linter.lintSource(source, 'jparsez.cblle');
    const unused = result.diagnostics.filter(d => d.ruleId === 'no-unused-working-storage');
    // JSON-CLIENT-DATA is referenced — must not appear in diagnostics
    expect(unused.find(d => d.message.includes('JSON-CLIENT-DATA'))).toBeUndefined();
    // JSON-UTF8 is not referenced — it must appear
    expect(unused.find(d => d.message.includes('JSON-UTF8'))).toBeDefined();
  });

  test('group item referenced in JSON PARSE without named paragraph is not flagged', () => {
    const source = `\
       IDENTIFICATION DIVISION.
         PROGRAM-ID. JPARSEZ.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 JSON-UTF8 PIC X(1000) value is all x'20'.
       01 CLIENT-DATA.
          03 CLIENTID PIC 9(9).
       PROCEDURE DIVISION.
           JSON PARSE JSON-UTF8 INTO CLIENT-DATA
             ON EXCEPTION
               DISPLAY "Error"
             NOT ON EXCEPTION
               DISPLAY "OK"
           END-JSON.
           GOBACK.
       End program JPARSEZ.
`;
    const linter = new Linter({ defaultFormat: SourceFormat.Free });
    const result = linter.lintSource(source, 'jparsez.cblle');
    const unused = result.diagnostics.filter(d => d.ruleId === 'no-unused-working-storage');
    expect(unused.find(d => d.message.includes('JSON-UTF8'))).toBeUndefined();
    expect(unused.find(d => d.message.includes('CLIENT-DATA'))).toBeUndefined();
  });

});

describe('require-stop-run', () => {

  test('does not fire when STOP RUN is in an earlier paragraph followed by a utility paragraph', () => {
    // Reproduces the false positive: MAIN-PARA ends with STOP RUN but LOAD-RATES
    // (a utility subroutine paragraph) appears after it without its own STOP RUN.
    // The rule must NOT fire because the procedure division does contain STOP RUN.
    const source = `\
       IDENTIFICATION DIVISION.
       PROGRAM-ID. SRCHODO.
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01  WS-ROW-COUNT        PIC 9(3) VALUE 0.
       PROCEDURE DIVISION.
       MAIN-PARA.
           PERFORM LOAD-RATES.
           STOP RUN.
       LOAD-RATES.
           MOVE 3 TO WS-ROW-COUNT.
`;
    const linter = new Linter({ defaultFormat: SourceFormat.Free });
    const result = linter.lintSource(source, 'srchodo.cblle');
    expect(result.diagnostics.find(d => d.ruleId === 'require-stop-run')).toBeUndefined();
  });

  test('fires when no paragraph contains STOP RUN or GOBACK', () => {
    const source = `\
       IDENTIFICATION DIVISION.
       PROGRAM-ID. NOSTOP.
       PROCEDURE DIVISION.
       MAIN-PARA.
           MOVE 1 TO SOME-VAR.
       UTIL-PARA.
           MOVE 2 TO SOME-VAR.
`;
    const linter = new Linter({ defaultFormat: SourceFormat.Free });
    const result = linter.lintSource(source, 'nostop.cblle');
    expect(result.diagnostics.find(d => d.ruleId === 'require-stop-run')).toBeDefined();
  });

});
