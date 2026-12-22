/**
 * Tests for the recursive-descent parser: statement nesting, sentences,
 * paragraph headers, conditions, data and environment divisions, parse issues
 * and the AST walker.
 */

import { tokenize } from '../src/lexer.js';
import { preprocess } from '../src/preprocessor.js';
import { parse } from '../src/parser.js';
import { walkUnit } from '../src/walker.js';
import { noAlterRule } from '../src/rules/noAlter.js';
import { noUnqualifiedGotoRule } from '../src/rules/noUnqualifiedGoto.js';
import { noComputeWithoutOnSizeErrorRule } from '../src/rules/noComputeWithoutOnSizeError.js';
import { noAbbreviatedConditionsRule } from '../src/rules/noAbbreviatedConditions.js';
import { noGobackInSubprogramRule } from '../src/rules/noGobackInSubprogram.js';
import {
  AstNode,
  CompilationUnit,
  EvaluateStatementNode,
  GenericStatementNode,
  IfStatementNode,
  NodeType,
  PerformStatementNode,
  SourceFormat,
  StatementBase,
} from '../src/types.js';

function parseFree(source: string): CompilationUnit {
  const { tokens, finalFormat, processOptions } = tokenize(source, SourceFormat.Free);
  const pre = preprocess(tokens, processOptions, finalFormat);
  return parse(pre.tokens, pre.sourceFormat, pre.processOptions);
}

/** Wrap procedure division text in a minimal program (free format, 7-space indent). */
function program(procedure: string, data = ''): string {
  const lines = [
    '       IDENTIFICATION DIVISION.',
    '       PROGRAM-ID. T.',
    '       DATA DIVISION.',
    '       WORKING-STORAGE SECTION.',
    '       01 A PIC 9(4).',
    '       01 B PIC 9(4).',
    ...(data ? data.split('\n') : []),
    '       PROCEDURE DIVISION.',
    ...procedure.split('\n').map(l => '       ' + l),
  ];
  return lines.join('\n') + '\n';
}

function collect(unit: CompilationUnit): AstNode[] {
  const out: AstNode[] = [];
  walkUnit(unit, n => out.push(n));
  return out;
}

function first<T extends AstNode>(unit: CompilationUnit, type: NodeType): T {
  const node = collect(unit).find(n => n.type === type);
  if (!node) throw new Error(`no ${type} node`);
  return node as T;
}

describe('parser – nesting', () => {
  test('IF / ELSE / END-IF produces then and else branches', () => {
    const unit = parseFree(program(
      'MAIN-PARA.\n  IF A = 1\n    MOVE 1 TO B\n  ELSE\n    MOVE 2 TO B\n  END-IF.\n  STOP RUN.'));
    const para = unit.procedureDivision!.paragraphs[0];
    expect(para.statements.map(s => s.type)).toEqual([NodeType.IfStatement, NodeType.StopRunStatement]);
    const ifNode = para.statements[0] as IfStatementNode;
    expect(ifNode.thenBranch).toHaveLength(1);
    expect(ifNode.elseBranch).toHaveLength(1);
    expect(ifNode.condition?.kind).toBe('relation');
  });

  test('nested IF inside IF', () => {
    const unit = parseFree(program(
      'MAIN-PARA.\n  IF A = 1\n    IF B = 2\n      MOVE 1 TO A\n    END-IF\n  END-IF.\n  STOP RUN.'));
    const outer = first<IfStatementNode>(unit, NodeType.IfStatement);
    expect(outer.thenBranch[0].type).toBe(NodeType.IfStatement);
  });

  test('a full stop closes every open scope', () => {
    const unit = parseFree(program('MAIN-PARA.\n  IF A = 1\n    IF B = 2\n      MOVE 1 TO A.\n  STOP RUN.'));
    const para = unit.procedureDivision!.paragraphs[0];
    expect(para.statements.map(s => s.type)).toEqual([NodeType.IfStatement, NodeType.StopRunStatement]);
    expect(para.sentences).toHaveLength(2);
  });

  test('inline PERFORM has a body', () => {
    const unit = parseFree(program(
      'MAIN-PARA.\n  PERFORM UNTIL A > 5\n    ADD 1 TO A\n  END-PERFORM.\n  STOP RUN.'));
    const perf = first<PerformStatementNode>(unit, NodeType.PerformStatement);
    expect(perf.isInline).toBe(true);
    expect(perf.body).toHaveLength(1);
    expect(perf.until?.kind).toBe('relation');
  });

  test('out-of-line PERFORM THRU records both targets', () => {
    const unit = parseFree(program('MAIN-PARA.\n  PERFORM X1 THRU X2.\n  STOP RUN.\nX1.\n  EXIT.\nX2.\n  EXIT.'));
    const perf = first<PerformStatementNode>(unit, NodeType.PerformStatement);
    expect(perf.hasThru).toBe(true);
    expect(perf.target).toBe('X1');
    expect(perf.thruTarget).toBe('X2');
    expect(perf.isInline).toBeFalsy();
  });

  test('EVALUATE WHEN bodies are parsed', () => {
    const unit = parseFree(program(
      'MAIN-PARA.\n  EVALUATE A\n    WHEN 1\n      MOVE 1 TO B\n    WHEN OTHER\n      MOVE 2 TO B\n  END-EVALUATE.\n  STOP RUN.'));
    const ev = first<EvaluateStatementNode>(unit, NodeType.EvaluateStatement);
    expect(ev.hasWhenOther).toBe(true);
    expect(ev.whens).toHaveLength(2);
    expect(ev.whens![0].body).toHaveLength(1);
    expect(ev.whens![1].isOther).toBe(true);
  });

  test('READ AT END and NOT AT END become handlers', () => {
    const unit = parseFree(program(
      'MAIN-PARA.\n  READ INFILE\n    AT END\n      MOVE 1 TO A\n    NOT AT END\n      MOVE 2 TO A\n  END-READ.\n  STOP RUN.'));
    const read = collect(unit).find(n => (n as GenericStatementNode).verb === 'READ') as StatementBase;
    expect(read.handlers?.map(h => h.kind)).toEqual(['AT END', 'NOT AT END']);
    expect(read.handlers![0].body).toHaveLength(1);
  });

  test('COMPUTE ON SIZE ERROR becomes a handler', () => {
    const unit = parseFree(program(
      'MAIN-PARA.\n  COMPUTE A = B * 2\n    ON SIZE ERROR\n      MOVE 0 TO A\n  END-COMPUTE.\n  STOP RUN.'));
    const compute = collect(unit).find(n => (n as GenericStatementNode).verb === 'COMPUTE') as StatementBase;
    expect(compute.handlers?.[0].kind).toBe('SIZE ERROR');
  });

  test('statements before the first paragraph are kept', () => {
    const unit = parseFree(program('  MOVE 1 TO A.\nMAIN-PARA.\n  STOP RUN.'));
    expect(unit.procedureDivision!.leadingStatements).toHaveLength(1);
    expect(unit.procedureDivision!.paragraphs).toHaveLength(1);
  });

  test('GO TO ... DEPENDING ON records all targets', () => {
    const unit = parseFree(program('MAIN-PARA.\n  GO TO P1 P2 DEPENDING ON A.\nP1.\n  EXIT.\nP2.\n  EXIT.'));
    const goTo = first<{ targets: string[]; hasDepending: boolean } & AstNode>(unit, NodeType.GoToStatement);
    expect(goTo.targets).toEqual(['P1', 'P2']);
    expect(goTo.hasDepending).toBe(true);
  });
});

describe('parser – paragraph and section headers', () => {
  test('digit-leading and END- paragraph names are headers', () => {
    const unit = parseFree(program('1000-MAIN.\n  GO TO END-PARA.\nEND-PARA.\n  STOP RUN.\nA.\n  EXIT.'));
    expect(unit.procedureDivision!.paragraphs.map(p => p.name)).toEqual(['1000-MAIN', 'END-PARA', 'A']);
  });

  test('sections own their paragraphs', () => {
    const unit = parseFree(program('S1 SECTION.\nP1.\n  EXIT.\nP2.\n  STOP RUN.'));
    const sections = unit.procedureDivision!.sections;
    expect(sections).toHaveLength(1);
    expect(sections[0].paragraphs.map(p => p.name)).toEqual(['P1', 'P2']);
  });
});

describe('parser – conditions', () => {
  function condition(text: string) {
    const unit = parseFree(program(`MAIN-PARA.\n  IF ${text}\n    CONTINUE\n  END-IF.\n  STOP RUN.`));
    return first<IfStatementNode>(unit, NodeType.IfStatement).condition!;
  }

  test('abbreviated condition is flagged', () => {
    const c = condition('A = 1 OR 2');
    expect(c.kind).toBe('compound');
    if (c.kind === 'compound' && c.right.kind === 'relation') expect(c.right.abbreviated).toBe(true);
    else throw new Error('expected compound with relation');
  });

  test('a full condition is not abbreviated', () => {
    const c = condition('A = 1 OR B = 2');
    if (c.kind === 'compound' && c.right.kind === 'relation') expect(c.right.abbreviated).toBe(false);
    else throw new Error('expected compound with relation');
  });

  test('parenthesised conditions', () => {
    const c = condition('(A = 1 OR B = 2) AND A < 9');
    expect(c.kind).toBe('compound');
    if (c.kind === 'compound') expect(c.op).toBe('AND');
  });

  test('class condition', () => {
    const c = condition('A IS NOT NUMERIC');
    expect(c).toMatchObject({ kind: 'class', className: 'NUMERIC', negated: true });
  });

  test('sign condition', () => {
    expect(condition('A IS POSITIVE')).toMatchObject({ kind: 'sign', sign: 'POSITIVE' });
  });

  test('worded relational operator', () => {
    expect(condition('A IS GREATER THAN OR EQUAL TO B')).toMatchObject({ kind: 'relation', operator: '>=' });
  });
});

describe('parser – environment and data divisions', () => {
  const full = [
    '       IDENTIFICATION DIVISION.',
    '       PROGRAM-ID. T.',
    '       ENVIRONMENT DIVISION.',
    '       CONFIGURATION SECTION.',
    '       SPECIAL-NAMES.',
    '           DECIMAL-POINT IS COMMA.',
    '       INPUT-OUTPUT SECTION.',
    '       FILE-CONTROL.',
    '           SELECT INFILE ASSIGN TO DISK-INFILE',
    '               ORGANIZATION IS SEQUENTIAL',
    '               FILE STATUS IS WS-FS.',
    '       DATA DIVISION.',
    '       FILE SECTION.',
    '       FD INFILE',
    '           BLOCK CONTAINS 10 RECORDS',
    '           RECORD CONTAINS 80 CHARACTERS.',
    '       01 IN-REC PIC X(80).',
    '       WORKING-STORAGE SECTION.',
    '       01 WS-FS PIC XX.',
    '       01 WS-TAB.',
    '          05 WS-ENTRY PIC 9(3) OCCURS 10 TIMES INDEXED BY IX.',
    '       PROCEDURE DIVISION.',
    '       MAIN-PARA.',
    '           MOVE 1,5 TO WS-FS.',
    '           STOP RUN.',
  ].join('\n') + '\n';

  test('SELECT entries and DECIMAL-POINT IS COMMA', () => {
    const unit = parseFree(full);
    expect(unit.environmentDivision?.decimalPointIsComma).toBe(true);
    expect(unit.environmentDivision?.fileControl[0]).toMatchObject({ name: 'INFILE', fileStatus: 'WS-FS' });
  });

  test('FD clauses are not mistaken for level numbers', () => {
    const unit = parseFree(full);
    expect(unit.dataDivision?.fileDescriptions?.map(f => f.name)).toEqual(['INFILE']);
    expect(unit.dataDivision?.fileSection.map(i => i.name)).toEqual(['IN-REC']);
  });

  test('OCCURS is not swallowed by PIC', () => {
    const unit = parseFree(full);
    const entry = unit.dataDivision!.workingStorage.find(i => i.name === 'WS-ENTRY')!;
    expect(entry.picClause).toBe('9(3)');
    expect(entry.hasOccurs).toBe(true);
    expect(entry.hasIndexedBy).toBe(true);
  });

  test('a well-formed program has no parse issues', () => {
    expect(parseFree(full).parseIssues).toEqual([]);
  });
});

describe('parser – parse issues and references', () => {
  test('an unknown verb is recorded as a parse issue and recovered', () => {
    const unit = parseFree(program('MAIN-PARA.\n  FROBNICATE A B.\n  STOP RUN.'));
    expect(unit.parseIssues!.length).toBeGreaterThan(0);
    const node = collect(unit).find(n => (n as StatementBase).recovered) as GenericStatementNode;
    expect(node.verb).toBe('FROBNICATE');
  });

  test('CALL arguments count as references', () => {
    const unit = parseFree(program(
      'MAIN-PARA.\n  CALL \'SUB\' USING A.\n  STOP RUN.', '       01 UNUSED PIC X.'));
    const items = unit.dataDivision!.workingStorage;
    expect(items.find(i => i.name === 'A')!.referenced).toBe(true);
    expect(items.find(i => i.name === 'UNUSED')!.referenced).toBe(false);
  });
});

describe('walker', () => {
  test('visits nested statements with parent and depth', () => {
    const unit = parseFree(program('MAIN-PARA.\n  IF A = 1\n    MOVE 1 TO B\n  END-IF.\n  STOP RUN.'));
    const seen: Array<[string, number]> = [];
    walkUnit(unit, (n, ctx) => seen.push([n.type, ctx.depth]));
    expect(seen).toEqual([
      [NodeType.IfStatement, 0],
      [NodeType.GenericStatement, 1],
      [NodeType.StopRunStatement, 0],
    ]);
  });
});

describe('rules reach nested statements', () => {
  test('ALTER inside IF', () => {
    const unit = parseFree(program('MAIN-PARA.\n  IF A = 1\n    ALTER P1 TO PROCEED TO P2\n  END-IF.\n  STOP RUN.\nP1.\n  EXIT.\nP2.\n  EXIT.'));
    expect(noAlterRule.check(unit)).toHaveLength(1);
  });

  test('GO TO inside PERFORM inline', () => {
    const unit = parseFree(program('MAIN-PARA.\n  PERFORM UNTIL A > 1\n    GO TO P1\n  END-PERFORM.\n  STOP RUN.\nP1.\n  EXIT.'));
    expect(noUnqualifiedGotoRule.check(unit)).toHaveLength(1);
  });

  test('COMPUTE with ON SIZE ERROR is not flagged; without is', () => {
    const ok = parseFree(program('MAIN-PARA.\n  COMPUTE A = B ON SIZE ERROR MOVE 0 TO A END-COMPUTE.\n  STOP RUN.'));
    expect(noComputeWithoutOnSizeErrorRule.check(ok)).toHaveLength(0);
    const bad = parseFree(program('MAIN-PARA.\n  IF A = 1\n    COMPUTE A = B * 2\n  END-IF.\n  STOP RUN.'));
    expect(noComputeWithoutOnSizeErrorRule.check(bad)).toHaveLength(1);
  });

  test('abbreviated condition message embeds the condition text', () => {
    const unit = parseFree(program('MAIN-PARA.\n  IF A = 1 OR 2\n    CONTINUE\n  END-IF.\n  STOP RUN.'));
    const diags = noAbbreviatedConditionsRule.check(unit);
    expect(diags).toHaveLength(1);
    expect(diags[0].message).toContain('"A = 1 OR 2"');
  });

  test('STOP RUN nested in IF of a subprogram', () => {
    const src = [
      '       IDENTIFICATION DIVISION.',
      '       PROGRAM-ID. T.',
      '       DATA DIVISION.',
      '       LINKAGE SECTION.',
      '       01 P PIC X.',
      '       PROCEDURE DIVISION USING P.',
      '       MAIN-PARA.',
      '           IF P = "X"',
      '               STOP RUN',
      '           END-IF.',
      '           GOBACK.',
    ].join('\n') + '\n';
    expect(noGobackInSubprogramRule.check(parseFree(src))).toHaveLength(1);
  });
});
