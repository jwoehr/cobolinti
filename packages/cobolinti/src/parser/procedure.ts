/**
 * Procedure Division parser.
 *
 * Structure:
 *   procedure division := header { section | paragraph | sentence }
 *   sentence           := statement-list '.'
 *   statement-list     := { statement }
 *
 * A full stop closes every open scope, and an explicit scope terminator
 * (END-IF, END-PERFORM, ...) closes exactly one. Both fall out of one rule:
 * a statement list returns, without consuming it, when it meets a full stop,
 * a scope terminator, ELSE, WHEN, a conditional phrase word or a paragraph
 * header. Each compound statement then consumes only its own terminator.
 *
 * Error recovery never throws. An unrecognised verb or a stray token becomes a
 * GenericStatement with `recovered` set, spanning the tokens up to the next
 * statement boundary, and a parse issue is recorded.
 */

import {
  AstNode,
  CallStatementNode,
  CloseStatementNode,
  EvaluateStatementNode,
  EvaluateWhenNode,
  ExpressionNode,
  GenericStatementNode,
  GoToStatementNode,
  HandlerKind,
  HandlerPhrase,
  IfStatementNode,
  NodeType,
  OpenStatementNode,
  ParagraphNode,
  PerformStatementNode,
  PerformVarying,
  ProcedureDivisionNode,
  Range,
  SectionNode,
  SentenceNode,
  StatementBase,
  TokenType,
} from '../types.js';
import { Cursor } from './cursor.js';
import { ExpressionParser } from './expressions.js';
import {
  OPAQUE_VERBS,
  SCOPE_TERMINATORS,
  STRUCTURED_VERBS,
  atOperandBoundary,
  atStatementStart,
} from './words.js';

/** Words that end a statement list without being statements themselves. */
/** The verbs that can carry each kind of conditional phrase. */
const HANDLER_VERBS: Record<string, ReadonlySet<string>> = {
  'SIZE ERROR': new Set(['ADD', 'SUBTRACT', 'MULTIPLY', 'DIVIDE', 'COMPUTE']),
  'AT END': new Set(['READ', 'RETURN', 'SEARCH']),
  'INVALID KEY': new Set(['READ', 'WRITE', 'REWRITE', 'DELETE', 'START']),
  'EXCEPTION': new Set(['CALL', 'ACCEPT', 'DISPLAY', 'INVOKE', 'JSON', 'XML', 'RECEIVE', 'SEND']),
  'OVERFLOW': new Set(['CALL', 'STRING', 'UNSTRING']),
  'END-OF-PAGE': new Set(['WRITE']),
};

const LIST_STOPS = new Set(['ELSE', 'WHEN', 'END', 'NOT', 'ON', 'AT', 'INVALID']);

/** Words that may appear in EVALUATE selectors without being operands. */
const SELECTOR_WORDS = new Set([
  'ANY', 'TRUE', 'FALSE', 'NOT', 'THRU', 'THROUGH', 'ALSO', 'IS', 'EQUAL',
  'TO', 'GREATER', 'LESS', 'THAN', 'OR', 'AND',
]);

const OPEN_MODE_WORDS = new Set(['INPUT', 'OUTPUT', 'I-O', 'EXTEND', 'WITH', 'NO', 'REWIND']);
const CLOSE_PHRASE_WORDS = new Set(['WITH', 'LOCK', 'NO', 'REWIND', 'REEL', 'UNIT', 'FOR', 'REMOVAL']);

/** Collect the names an expression refers to. */
function namesOf(expr: ExpressionNode | null | undefined, out: string[]): void {
  if (!expr) return;
  switch (expr.kind) {
    case 'name':
      out.push(expr.name, ...expr.qualifiers);
      expr.subscripts.forEach(s => namesOf(s, out));
      namesOf(expr.refMod?.start, out);
      namesOf(expr.refMod?.length, out);
      break;
    case 'function':
      expr.args.forEach(a => namesOf(a, out));
      break;
    case 'unary':
      namesOf(expr.operand, out);
      break;
    case 'binary':
      namesOf(expr.left, out);
      namesOf(expr.right, out);
      break;
    default:
      break;
  }
}

export class ProcedureParser {
  /** Kinds of the conditional phrases whose bodies are being parsed, outermost first. */
  private readonly openHandlers: HandlerKind[] = [];

  constructor(
    private readonly c: Cursor,
    private readonly ex: ExpressionParser,
  ) {}

  // -------------------------------------------------------------------------
  // Division, sections, paragraphs and sentences
  // -------------------------------------------------------------------------

  parseProcedureDivision(): ProcedureDivisionNode {
    const c = this.c;
    const startTok = c.peek(); // PROCEDURE

    // Header: PROCEDURE DIVISION [USING ...] [RETURNING ...] .
    let hasUsingPhrase = false;
    while (!c.eof() && !c.isFullStop() && !atStatementStart(c)) {
      if (c.matchWord('USING')) hasUsingPhrase = true;
      c.advance();
    }
    if (!c.acceptFullStop()) {
      c.addIssue(c.peek().range, 'Expected full stop after PROCEDURE DIVISION header');
    }

    const node: ProcedureDivisionNode = {
      type: NodeType.ProcedureDivision,
      sections: [],
      paragraphs: [],
      hasUsingPhrase: hasUsingPhrase || undefined,
      range: c.rangeFrom(startTok),
    };

    this.parseBody(node);
    return node;
  }

  private parseBody(node: ProcedureDivisionNode): void {
    const c = this.c;
    let section: SectionNode | null = null;
    let para: ParagraphNode | null = null;

    const extend = (target: { range: Range }): void => {
      const last = c.lastConsumed();
      if (last) target.range = { start: target.range.start, end: last.range.end };
    };

    while (!c.eof()) {
      if (this.atProgramEnd()) {
        // END PROGRAM name . closes this program; the caller continues with any next program.
        c.skipToFullStop();
        break;
      }
      if (this.atIdentificationDivision()) break;

      if (c.matchWord('DECLARATIVES') && c.isFullStop(1)) {
        c.advance();
        c.advance();
        continue;
      }
      if (c.matchWord('END') && c.matchWord('DECLARATIVES', 1)) {
        c.skipToFullStop();
        continue;
      }

      const header = this.tryHeader();
      if (header) {
        if (header.kind === 'section') {
          section = { type: NodeType.Section, name: header.name, paragraphs: [], range: header.range };
          node.sections.push(section);
          para = null;
        } else {
          para = { type: NodeType.Paragraph, name: header.name, statements: [], sentences: [], range: header.range };
          (section ? section.paragraphs : node.paragraphs).push(para);
        }
        continue;
      }

      const sentence = this.parseSentence();
      if (!sentence) continue;
      if (para) {
        para.statements.push(...sentence.statements);
        para.sentences!.push(sentence);
        extend(para);
      } else if (section) {
        (section.leadingStatements ??= []).push(...sentence.statements);
      } else {
        (node.leadingStatements ??= []).push(...sentence.statements);
      }
      if (section) extend(section);
    }
  }

  private atProgramEnd(): boolean {
    return this.c.matchWord('END') && this.c.matchWord('PROGRAM', 1);
  }

  private atIdentificationDivision(): boolean {
    return this.c.matchAnyWord(['IDENTIFICATION', 'ID']) && this.c.matchWord('DIVISION', 1);
  }

  /** True when the cursor is on "name SECTION" or "name ." that is not a statement. */
  private looksLikeHeader(): boolean {
    const c = this.c;
    const t = c.peek();
    const isName = c.isWord() || (t.type === TokenType.Literal && /^\d+$/.test(t.value));
    if (!isName) return false;
    if (c.isWord()) {
      const up = c.up();
      if (atStatementStart(c) || SCOPE_TERMINATORS.has(up) || LIST_STOPS.has(up)) return false;
    }
    return c.matchWord('SECTION', 1) || c.isFullStop(1);
  }

  private tryHeader(): { kind: 'section' | 'paragraph'; name: string; range: Range } | null {
    const c = this.c;
    if (!this.looksLikeHeader()) return null;
    const nameTok = c.advance();
    const name = nameTok.value.toUpperCase();
    if (c.acceptWord('SECTION')) {
      if (c.peek().type === TokenType.Literal) c.advance(); // segment number
      if (!c.acceptFullStop()) c.addIssue(c.peek().range, `Expected full stop after section header ${name}`);
      return { kind: 'section', name, range: c.rangeFrom(nameTok) };
    }
    c.advance(); // full stop
    return { kind: 'paragraph', name, range: c.rangeFrom(nameTok) };
  }

  private parseSentence(): SentenceNode | null {
    const c = this.c;
    const startTok = c.peek();
    const statements = this.parseStatementList();

    if (c.isFullStop()) {
      c.advance();
    } else if (!c.eof() && !this.atProgramEnd() && !this.atIdentificationDivision()) {
      if (this.looksLikeHeader()) {
        if (statements.length > 0) {
          c.addIssue(startTok.range, 'Missing full stop before paragraph or section header');
        }
      } else {
        // A token the list could not consume: a stray terminator, ELSE, WHEN or phrase word.
        const stray = c.advance();
        c.addIssue(stray.range, `Unexpected "${stray.value}"`);
        const node: GenericStatementNode = {
          type: NodeType.GenericStatement,
          verb: stray.value.toUpperCase(),
          recovered: true,
          range: stray.range,
        };
        statements.push(node);
      }
    }

    if (statements.length === 0) return null;
    return {
      type: NodeType.Sentence,
      statements,
      range: c.rangeFrom(startTok),
    };
  }

  // -------------------------------------------------------------------------
  // Statement lists
  // -------------------------------------------------------------------------

  private atListBoundary(): boolean {
    const c = this.c;
    if (c.eof() || c.isFullStop()) return true;
    if (!c.isWord()) return false;
    const up = c.up();
    return SCOPE_TERMINATORS.has(up) || LIST_STOPS.has(up);
  }

  parseStatementList(): AstNode[] {
    const c = this.c;
    const out: AstNode[] = [];
    for (;;) {
      if (this.atListBoundary()) break;
      if (this.looksLikeHeader()) break;
      if (this.atIdentificationDivision()) break;
      const before = c.pos;
      out.push(this.parseStatement());
      if (c.pos === before) c.advance(); // guarantee progress
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // Statements
  // -------------------------------------------------------------------------

  private parseStatement(): AstNode {
    const c = this.c;
    const t = c.peek();

    if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) return this.parseExec();

    if (!c.isWord()) return this.parseRecovered(`Unexpected "${t.value}"`);

    const verb = c.up();
    switch (verb) {
      case 'IF': return this.parseIf();
      case 'EVALUATE': return this.parseEvaluate();
      case 'PERFORM': return this.parsePerform();
      case 'GO': return this.parseGoTo();
      case 'CALL': return this.parseCall();
      case 'OPEN': return this.parseOpenClose(NodeType.OpenStatement);
      case 'CLOSE': return this.parseOpenClose(NodeType.CloseStatement);
      case 'COMPUTE': return this.parseCompute();
      case 'EXIT': return this.parseExit();
      case 'STOP': return this.parseStop();
      case 'NEXT': return c.matchWord('SENTENCE', 1)
        ? this.parseNextSentence()
        : this.parseRecovered('Unrecognized statement "NEXT"');
      case 'ALTER':
      case 'EXAMINE':
      case 'GOBACK': return this.parseSimpleTyped(verb);
      default: break;
    }

    if (STRUCTURED_VERBS.has(verb) || OPAQUE_VERBS.has(verb)) return this.parseGeneric();

    // A dialect verb or garbage: consume to the next boundary.
    return this.parseRecovered(`Unrecognized statement "${t.value}"`);
  }

  /** Statements that need no special structure: MOVE, ADD, DISPLAY, READ, WRITE, SET, ... */
  private parseGeneric(): GenericStatementNode {
    const c = this.c;
    const startTok = c.advance();
    const verb = startTok.value.toUpperCase();
    const node: GenericStatementNode = { type: NodeType.GenericStatement, verb, range: startTok.range };
    if (verb === 'MOVE' || verb === 'ADD' || verb === 'SUBTRACT') {
      node.hasCorresponding = c.matchAnyWord(['CORRESPONDING', 'CORR']);
    }
    this.consumeClauses(verb, node);
    node.range = c.rangeFrom(startTok);
    return node;
  }

  private parseRecovered(message: string): GenericStatementNode {
    const c = this.c;
    const startTok = c.advance();
    c.addIssue(startTok.range, message);
    const verb = startTok.value.toUpperCase();
    const node: GenericStatementNode = {
      type: NodeType.GenericStatement,
      verb,
      recovered: true,
      range: startTok.range,
    };
    this.consumeClauses(verb, node);
    node.range = c.rangeFrom(startTok);
    return node;
  }

  private parseSimpleTyped(verb: string): AstNode {
    const c = this.c;
    const startTok = c.advance();
    const type = verb === 'ALTER' ? NodeType.AlterStatement
      : verb === 'EXAMINE' ? NodeType.ExamineStatement
        : NodeType.GobackStatement;
    const node: StatementBase = { type, range: startTok.range };
    this.consumeClauses(verb, node);
    node.range = c.rangeFrom(startTok);
    return node;
  }

  private parseStop(): AstNode {
    const c = this.c;
    const startTok = c.advance();
    if (c.acceptWord('RUN')) {
      const node: StatementBase = { type: NodeType.StopRunStatement, range: c.rangeFrom(startTok) };
      return node;
    }
    const node: GenericStatementNode = { type: NodeType.GenericStatement, verb: 'STOP', range: startTok.range };
    this.consumeClauses('STOP', node);
    node.range = c.rangeFrom(startTok);
    return node;
  }

  private parseNextSentence(): GenericStatementNode {
    const c = this.c;
    const startTok = c.advance(); // NEXT
    c.acceptWord('SENTENCE');
    return { type: NodeType.GenericStatement, verb: 'NEXT', range: c.rangeFrom(startTok) };
  }

  private parseExit(): GenericStatementNode {
    const c = this.c;
    const startTok = c.advance(); // EXIT
    // EXIT PERFORM, EXIT PARAGRAPH, ... must not be mistaken for a following PERFORM statement.
    if (!c.acceptWord('PROGRAM', 'PARAGRAPH', 'SECTION', 'METHOD', 'FUNCTION') && c.acceptWord('PERFORM')) {
      c.acceptWord('CYCLE');
    }
    const node: GenericStatementNode = { type: NodeType.GenericStatement, verb: 'EXIT', range: startTok.range };
    this.consumeClauses('EXIT', node);
    node.range = c.rangeFrom(startTok);
    return node;
  }

  private parseExec(): AstNode {
    const c = this.c;
    const { text, token } = c.consumeExecBlock();
    return {
      type: NodeType.ExecSqlStatement,
      body: text,
      range: c.rangeFrom(token),
    } as AstNode;
  }

  // -------------------------------------------------------------------------
  // Clause consumption shared by most statements
  // -------------------------------------------------------------------------

  /**
   * Consume the clauses of a statement whose verb has been consumed: operands,
   * phrase words, conditional phrases with their imperative statements, and the
   * statement's own END-verb terminator.
   */
  private consumeClauses(verb: string, node: StatementBase): void {
    const c = this.c;
    const names: string[] = [];

    for (;;) {
      if (c.eof() || c.isFullStop()) break;
      const t = c.peek();

      if (c.isWord()) {
        const up = c.up();
        if (SCOPE_TERMINATORS.has(up)) {
          if (up === `END-${verb}`) {
            c.advance();
            node.hasTerminator = true;
          }
          break;
        }
        if (up === 'ELSE' || up === 'END') break;
        if (up === 'WHEN') {
          if (verb !== 'SEARCH') break;
          (node.handlers ??= []).push(this.parseSearchWhen());
          continue;
        }
        const handler = this.peekHandler(verb);
        if (handler && this.belongsToEnclosing(handler.kind, node)) break;
        if (handler) {
          (node.handlers ??= []).push(this.parseHandler(handler));
          continue;
        }
        if (atStatementStart(c)) break;
        // A phrase that belongs to an enclosing statement, e.g. NOT AT END after a nested MOVE.
        if (this.peekHandler(null)) break;
        if (atOperandBoundary(c)) {
          c.advance(); // phrase word
          continue;
        }
      }

      if (t.type === TokenType.Literal || c.isWord()) {
        const before = c.pos;
        namesOf(this.ex.operand(), names);
        if (c.pos === before) c.advance();
        continue;
      }

      if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) break;
      c.advance(); // operator or punctuation
    }

    if (names.length > 0) node.operands = [...new Set([...(node.operands ?? []), ...names])];
  }

  // -------------------------------------------------------------------------
  // Conditional phrases: ON SIZE ERROR, AT END, INVALID KEY, ON EXCEPTION, ...
  // -------------------------------------------------------------------------

  /** The conditional phrase at the cursor. A null verb accepts the phrase of any verb. */
  private peekHandler(verb: string | null): { kind: HandlerKind; length: number } | null {
    const c = this.c;
    let o = 0;
    const negated = c.matchWord('NOT', o);
    if (negated) o++;
    const on = c.matchWord('ON', o);
    const at = c.matchWord('AT', o);
    if (on || at) o++;

    let base: string | null = null;
    let length = o;
    if (!at && c.matchWord('SIZE', o) && c.matchWord('ERROR', o + 1)) {
      base = 'SIZE ERROR';
      length = o + 2;
    } else if (!at && c.matchWord('EXCEPTION', o)) {
      base = 'EXCEPTION';
      length = o + 1;
    } else if (!at && c.matchWord('OVERFLOW', o)) {
      base = 'OVERFLOW';
      length = o + 1;
    } else if (!on && !at && c.matchWord('INVALID', o)) {
      base = 'INVALID KEY';
      length = o + (c.matchWord('KEY', o + 1) ? 2 : 1);
    } else if (!on && (c.matchWord('END-OF-PAGE', o) || c.matchWord('EOP', o))) {
      base = 'END-OF-PAGE';
      length = o + 1;
    } else if (!on && c.matchWord('END', o) && !c.matchWord('PROGRAM', o + 1)
      && (at || (verb !== null && HANDLER_VERBS['AT END'].has(verb)))) {
      base = 'AT END';
      length = o + 1;
    }
    if (!base || (verb !== null && !HANDLER_VERBS[base].has(verb))) return null;
    return { kind: (negated ? `NOT ${base}` : base) as HandlerKind, length };
  }

  /**
   * True when a NOT phrase cannot belong to the statement because it has not
   * taken the matching positive phrase, while an enclosing statement is still
   * inside that positive phrase. In `JSON PARSE ... ON EXCEPTION DISPLAY "E"
   * NOT ON EXCEPTION ...`, an unterminated nested DISPLAY is imperative and
   * the NOT phrase closes the enclosing statement's ON EXCEPTION.
   */
  private belongsToEnclosing(kind: HandlerKind, node: StatementBase): boolean {
    if (!kind.startsWith('NOT ')) return false;
    const positive = kind.slice(4);
    return this.openHandlers.includes(positive as HandlerKind)
      && !(node.handlers ?? []).some(h => h.kind === positive);
  }

  private parseHandler(h: { kind: HandlerKind; length: number }): HandlerPhrase {
    const c = this.c;
    const startTok = c.peek();
    for (let i = 0; i < h.length; i++) c.advance();
    this.openHandlers.push(h.kind);
    const body = this.parseStatementList();
    this.openHandlers.pop();
    return { kind: h.kind, range: c.rangeFrom(startTok), body };
  }

  private parseSearchWhen(): HandlerPhrase {
    const c = this.c;
    const startTok = c.advance(); // WHEN
    const condition = this.ex.condition() ?? undefined;
    if (!condition) c.addIssue(c.peek().range, 'Expected condition after WHEN');
    const body = this.parseStatementList();
    return { kind: 'WHEN', range: c.rangeFrom(startTok), condition, body };
  }

  // -------------------------------------------------------------------------
  // IF
  // -------------------------------------------------------------------------

  private parseIf(): IfStatementNode {
    const c = this.c;
    const startTok = c.advance(); // IF
    const node: IfStatementNode = {
      type: NodeType.IfStatement,
      condition: null,
      thenBranch: [],
      range: startTok.range,
    };

    node.condition = this.ex.condition();
    if (!node.condition) {
      node.recovered = true;
      c.addIssue(c.peek().range, 'Expected condition after IF');
      while (!c.eof() && !c.isFullStop() && !atStatementStart(c) && !c.matchWord('THEN')
        && !c.matchWord('ELSE') && !(c.isWord() && SCOPE_TERMINATORS.has(c.up()))) {
        c.advance();
      }
    }
    c.acceptWord('THEN');
    node.thenBranch = this.parseStatementList();
    if (c.acceptWord('ELSE')) node.elseBranch = this.parseStatementList();
    if (c.acceptWord('END-IF')) node.hasTerminator = true;
    node.range = c.rangeFrom(startTok);
    return node;
  }

  // -------------------------------------------------------------------------
  // EVALUATE
  // -------------------------------------------------------------------------

  private parseEvaluate(): EvaluateStatementNode {
    const c = this.c;
    const startTok = c.advance(); // EVALUATE
    const node: EvaluateStatementNode = {
      type: NodeType.EvaluateStatement,
      hasWhenOther: false,
      subjects: [],
      whens: [],
      range: startTok.range,
    };

    for (;;) {
      const subject = this.ex.condition();
      if (!subject) break;
      node.subjects!.push(subject);
      if (!c.acceptWord('ALSO')) break;
    }

    while (c.matchWord('WHEN')) {
      const whenTok = c.advance();
      const when: EvaluateWhenNode = {
        type: NodeType.EvaluateWhen,
        isOther: false,
        selectorText: '',
        body: [],
        range: whenTok.range,
      };
      if (c.matchAnyWord(['OTHER', 'OTHERS'])) {
        c.advance();
        when.isOther = true;
        node.hasWhenOther = true;
      } else {
        const parts: string[] = [];
        while (!c.eof() && !c.isFullStop() && !atStatementStart(c)
          && !c.matchWord('WHEN') && !c.matchWord('ELSE') && !c.matchWord('END')
          && !(c.isWord() && SCOPE_TERMINATORS.has(c.up()))) {
          const before = c.pos;
          if (c.isWord() && SELECTOR_WORDS.has(c.up())) {
            parts.push(c.advance().value.toUpperCase());
          } else if (c.peek().type === TokenType.Literal || c.isWord()) {
            const operand = this.ex.operand();
            if (operand) parts.push(operand.text.toUpperCase());
          } else {
            parts.push(c.advance().value);
          }
          if (c.pos === before) c.advance();
        }
        when.selectorText = parts.join(' ');
      }
      when.body = this.parseStatementList();
      when.range = c.rangeFrom(whenTok);
      node.whens!.push(when);
    }

    if (c.acceptWord('END-EVALUATE')) node.hasTerminator = true;
    node.range = c.rangeFrom(startTok);
    return node;
  }

  // -------------------------------------------------------------------------
  // PERFORM
  // -------------------------------------------------------------------------

  private acceptTest(node: PerformStatementNode): void {
    const c = this.c;
    if (c.matchWord('WITH') && c.matchWord('TEST', 1)) c.advance();
    if (c.matchWord('TEST') && c.matchAnyWord(['BEFORE', 'AFTER'], 1)) {
      c.advance();
      node.testAfter = c.advance().value.toUpperCase() === 'AFTER';
    }
  }

  private parseVarying(): PerformVarying {
    const c = this.c;
    const nameExpr = this.ex.operand();
    const varying: PerformVarying = { name: nameExpr && nameExpr.kind === 'name' ? nameExpr.name : '' };
    if (c.acceptWord('FROM')) varying.from = this.ex.arith() ?? undefined;
    if (c.acceptWord('BY')) varying.by = this.ex.arith() ?? undefined;
    if (c.acceptWord('UNTIL')) varying.until = this.ex.condition();
    return varying;
  }

  private parsePerform(): PerformStatementNode {
    const c = this.c;
    const startTok = c.advance(); // PERFORM
    const node: PerformStatementNode = {
      type: NodeType.PerformStatement,
      hasThru: false,
      range: startTok.range,
    };
    let isInline = true;

    this.acceptTest(node);

    // A procedure name starts an out-of-line PERFORM, unless it is a repeat count ("N TIMES").
    if (c.isWord() && !atOperandBoundary(c) && !c.matchWord('TIMES', 1)) {
      const nameTok = c.advance();
      node.target = nameTok.value.toUpperCase();
      c.reference(node.target);
      isInline = false;
      if (c.matchAnyWord(['OF', 'IN']) && c.isWord(1)) {
        c.advance();
        c.advance();
      }
      if (c.matchAnyWord(['THRU', 'THROUGH'])) {
        c.advance();
        node.hasThru = true;
        if (c.isWord() && !atOperandBoundary(c)) {
          node.thruTarget = c.advance().value.toUpperCase();
          c.reference(node.thruTarget);
        }
      }
    }

    for (;;) {
      this.acceptTest(node);
      const t = c.peek();
      if ((t.type === TokenType.Literal || c.isWord()) && c.matchWord('TIMES', 1)) {
        node.times = this.ex.operand() ?? undefined;
        c.advance(); // TIMES
      } else if (c.acceptWord('UNTIL')) {
        node.until = this.ex.condition();
        if (!node.until) c.addIssue(c.peek().range, 'Expected condition after UNTIL');
      } else if (c.acceptWord('VARYING')) {
        node.varying = [this.parseVarying()];
        while (c.acceptWord('AFTER')) node.varying.push(this.parseVarying());
        node.until = node.varying[0].until;
      } else {
        break;
      }
    }

    if (isInline) {
      node.isInline = true;
      node.body = this.parseStatementList();
      if (c.acceptWord('END-PERFORM')) {
        node.hasTerminator = true;
      } else {
        c.addIssue(startTok.range, 'Inline PERFORM is not closed by END-PERFORM');
      }
    }

    node.range = c.rangeFrom(startTok);
    return node;
  }

  // -------------------------------------------------------------------------
  // GO TO, CALL, OPEN, CLOSE, COMPUTE
  // -------------------------------------------------------------------------

  private atClauseEnd(): boolean {
    const c = this.c;
    if (c.eof() || c.isFullStop() || atStatementStart(c)) return true;
    const t = c.peek();
    if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) return true;
    if (!c.isWord()) return false;
    const up = c.up();
    return SCOPE_TERMINATORS.has(up) || up === 'ELSE' || up === 'WHEN' || up === 'END';
  }

  private parseGoTo(): GoToStatementNode {
    const c = this.c;
    const startTok = c.advance(); // GO
    c.acceptWord('TO');
    const node: GoToStatementNode = {
      type: NodeType.GoToStatement,
      targets: [],
      hasDepending: false,
      range: startTok.range,
    };
    while (!this.atClauseEnd()) {
      if (c.matchWord('DEPENDING')) {
        c.advance();
        c.acceptWord('ON');
        node.hasDepending = true;
        const names: string[] = [];
        namesOf(this.ex.operand(), names);
        if (names.length > 0) node.operands = names;
        continue;
      }
      if (c.isWord()) {
        const name = c.advance().value.toUpperCase();
        node.targets.push(name);
        c.reference(name);
      } else {
        c.advance();
      }
    }
    node.range = c.rangeFrom(startTok);
    return node;
  }

  private parseCall(): CallStatementNode {
    const c = this.c;
    const startTok = c.advance(); // CALL
    const node: CallStatementNode = {
      type: NodeType.CallStatement,
      target: '',
      isStatic: false,
      range: startTok.range,
    };
    const t = c.peek();
    if (t.type === TokenType.Literal) {
      node.target = t.value.replace(/^['"]|['"]$/g, '');
      node.isStatic = true;
      c.advance();
    } else if (c.isWord() && !atOperandBoundary(c)) {
      const names: string[] = [];
      namesOf(this.ex.operand(), names);
      node.target = names[0] ?? '';
      node.operands = names;
    } else {
      c.addIssue(t.range, 'Expected call target after CALL');
    }
    this.consumeClauses('CALL', node);
    node.range = c.rangeFrom(startTok);
    return node;
  }

  private parseOpenClose(type: NodeType.OpenStatement | NodeType.CloseStatement): OpenStatementNode | CloseStatementNode {
    const c = this.c;
    const startTok = c.advance(); // OPEN / CLOSE
    const skip = type === NodeType.OpenStatement ? OPEN_MODE_WORDS : CLOSE_PHRASE_WORDS;
    const fileNames: string[] = [];
    while (!this.atClauseEnd()) {
      if (c.isWord() && !skip.has(c.up())) {
        const name = c.advance().value.toUpperCase();
        fileNames.push(name);
        c.reference(name);
      } else {
        c.advance();
      }
    }
    return { type, fileNames, range: c.rangeFrom(startTok) } as OpenStatementNode | CloseStatementNode;
  }

  private parseCompute(): GenericStatementNode {
    const c = this.c;
    const startTok = c.advance(); // COMPUTE
    const node: GenericStatementNode = { type: NodeType.GenericStatement, verb: 'COMPUTE', range: startTok.range };
    const names: string[] = [];

    // Targets up to '='
    while (!this.atClauseEnd() && !c.isOperator('=') && !c.matchWord('EQUAL')) {
      if (c.matchWord('ROUNDED')) {
        c.advance();
        continue;
      }
      const before = c.pos;
      if (c.isWord() || c.peek().type === TokenType.Literal) namesOf(this.ex.operand(), names);
      if (c.pos === before) c.advance();
    }
    if (c.isOperator('=') || c.matchWord('EQUAL')) {
      c.advance();
      const expr = this.ex.arith();
      if (expr) {
        node.expression = expr;
        namesOf(expr, names);
      } else {
        c.addIssue(c.peek().range, 'Expected expression after COMPUTE =');
      }
    }
    if (names.length > 0) node.operands = [...new Set(names)];
    this.consumeClauses('COMPUTE', node);
    node.range = c.rangeFrom(startTok);
    return node;
  }
}
