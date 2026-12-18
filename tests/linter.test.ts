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
    expect(rules.length).toBeGreaterThanOrEqual(5);
    const ids = rules.map(r => r.id);
    expect(ids).toContain('no-alter');
    expect(ids).toContain('no-unqualified-goto');
    expect(ids).toContain('no-unused-working-storage');
    expect(ids).toContain('paragraph-too-long');
    expect(ids).toContain('require-stop-run');
    expect(ids).toContain('sql-missing-sqlca');
  });
});
