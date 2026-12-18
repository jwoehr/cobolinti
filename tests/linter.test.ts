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
