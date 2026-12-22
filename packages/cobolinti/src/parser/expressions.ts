/**
 * Expression and condition parser.
 *
 * Grammar summary (all rules are total: they return null and leave the cursor
 * where it was, or at a clean token boundary, when the input does not match):
 *
 *   condition      := or-cond
 *   or-cond        := and-cond { OR and-cond }
 *   and-cond       := not-cond { AND not-cond }
 *   not-cond       := [NOT] primary-cond
 *   primary-cond   := '(' condition ')' | relation | class | sign | condition-name
 *   relation       := arith [IS] [NOT] relop arith
 *   arith          := term { ('+' | '-') term }
 *   term           := power { ('*' | '/') power }
 *   power          := unary [ '**' power ]
 *   unary          := [ '+' | '-' ] primary
 *   primary        := '(' arith ')' | operand
 *   operand        := literal | figurative | FUNCTION name [( args )]
 *                     | name { (OF | IN) name } [( subscripts )] [( start : length )]
 */

import {
  ConditionNode,
  ExpressionNode,
  NameExpression,
  Range,
  RelationalOperator,
  TokenType,
} from '../types.js';
import { Cursor } from './cursor.js';
import {
  CLASS_NAMES,
  FIGURATIVE_CONSTANTS,
  SIGN_NAMES,
  atOperandBoundary,
} from './words.js';

/** Prefixes of hexadecimal, national and boolean literals, e.g. X'20', N"abc". */
const LITERAL_PREFIX = /^(?:X|N|Z|B|G|BX|NX|GX|HX)$/i;

export class ExpressionParser {
  constructor(private readonly c: Cursor) {}

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  private textSince(mark: number): string {
    return this.c.tokens.slice(mark, this.c.pos).map(t => t.value).join(' ');
  }

  private rangeSince(mark: number): Range {
    const first = this.c.tokens[mark];
    const last = this.c.tokens[Math.max(mark, this.c.pos - 1)];
    return { start: first.range.start, end: last.range.end };
  }

  // -------------------------------------------------------------------------
  // Operands
  // -------------------------------------------------------------------------

  /**
   * Parse one operand: a literal, a figurative constant, a function call or a
   * (possibly qualified, subscripted and reference-modified) name. Every name
   * is recorded as referenced.
   */
  operand(): ExpressionNode | null {
    const c = this.c;
    const mark = c.mark();
    const t = c.peek();

    if (t.type === TokenType.Literal) {
      c.advance();
      const isString = t.value.startsWith("'") || t.value.startsWith('"');
      return {
        kind: 'literal',
        literalKind: isString ? 'string' : 'number',
        text: t.value,
        range: t.range,
      };
    }

    if (!c.isWord()) return null;
    const up = c.up();

    // Hexadecimal and national literal prefixes: X'20', N'abc'
    if (LITERAL_PREFIX.test(up) && c.peek(1).type === TokenType.Literal && c.adjacentToPrevious(1)) {
      c.advance();
      c.advance();
      return { kind: 'literal', literalKind: 'string', text: this.textSince(mark), range: this.rangeSince(mark) };
    }

    if (up === 'ALL') {
      const next = c.peek(1);
      if (next.type === TokenType.Literal || (c.isWord(1) && FIGURATIVE_CONSTANTS.has(c.up(1)))) {
        c.advance();
        this.operand();
        return { kind: 'literal', literalKind: 'figurative', text: this.textSince(mark), range: this.rangeSince(mark) };
      }
    }

    if (FIGURATIVE_CONSTANTS.has(up)) {
      c.advance();
      return { kind: 'literal', literalKind: 'figurative', text: t.value, range: t.range };
    }

    if (up === 'FUNCTION') return this.functionCall();

    if (atOperandBoundary(c)) return null;
    return this.name();
  }

  private functionCall(): ExpressionNode | null {
    const c = this.c;
    const mark = c.mark();
    c.advance(); // FUNCTION
    if (!c.isWord()) return null;
    const name = c.advance().value.toUpperCase();
    const args: ExpressionNode[] = [];
    if (c.isPunct('(')) {
      c.advance();
      while (!c.eof() && !c.isPunct(')') && !c.isFullStop()) {
        const before = c.pos;
        const arg = this.arith() ?? this.operand();
        if (arg) args.push(arg);
        if (c.pos === before) c.advance(); // guarantee progress on unexpected tokens
      }
      c.acceptPunct(')');
    }
    return { kind: 'function', name, args, text: this.textSince(mark), range: this.rangeSince(mark) };
  }

  private name(): NameExpression {
    const c = this.c;
    const mark = c.mark();
    const first = c.advance();
    const name = first.value.toUpperCase();
    c.reference(name);

    const qualifiers: string[] = [];
    while ((c.matchWord('OF') || c.matchWord('IN')) && c.isWord(1) && !atOperandBoundaryAt(c, 1)) {
      c.advance();
      const q = c.advance().value.toUpperCase();
      qualifiers.push(q);
      c.reference(q);
    }

    const subscripts: ExpressionNode[] = [];
    let refMod: NameExpression['refMod'];
    while (c.isPunct('(')) {
      c.advance();
      const firstExpr = this.subscriptExpr();
      if (c.isPunct(':')) {
        c.advance();
        const length = c.isPunct(')') ? undefined : this.arith() ?? undefined;
        if (firstExpr) refMod = { start: firstExpr, length };
        c.acceptPunct(')');
        continue;
      }
      if (firstExpr) subscripts.push(firstExpr);
      while (!c.eof() && !c.isPunct(')') && !c.isFullStop()) {
        const before = c.pos;
        const next = this.subscriptExpr();
        if (next) subscripts.push(next);
        if (c.pos === before) c.advance();
      }
      c.acceptPunct(')');
    }

    return {
      kind: 'name',
      name,
      qualifiers,
      subscripts,
      refMod,
      text: this.textSince(mark),
      range: this.rangeSince(mark),
    };
  }

  private subscriptExpr(): ExpressionNode | null {
    if (this.c.matchWord('ALL') && !(this.c.peek(1).type === TokenType.Literal)) {
      const mark = this.c.mark();
      this.c.advance();
      return { kind: 'literal', literalKind: 'figurative', text: 'ALL', range: this.rangeSince(mark) };
    }
    return this.arith();
  }

  // -------------------------------------------------------------------------
  // Arithmetic
  // -------------------------------------------------------------------------

  arith(): ExpressionNode | null {
    return this.additive();
  }

  /** A numeric literal glued to a sign, such as "-1" in "A -1", is a binary operation here. */
  private signedLiteralOp(): '+' | '-' | null {
    const t = this.c.peek();
    if (t.type === TokenType.Literal && /^[+-]\d/.test(t.value)) return t.value[0] as '+' | '-';
    return null;
  }

  private additive(): ExpressionNode | null {
    const c = this.c;
    const mark = c.mark();
    let left = this.term();
    if (!left) return null;
    for (;;) {
      let op: '+' | '-' | null = null;
      if (c.isOperator('+')) op = '+';
      else if (c.isOperator('-')) op = '-';

      if (op) {
        c.advance();
        const right = this.term();
        if (!right) break;
        left = { kind: 'binary', op, left, right, text: this.textSince(mark), range: this.rangeSince(mark) };
        continue;
      }

      const signed = this.signedLiteralOp();
      if (signed) {
        const lit = c.advance();
        const right: ExpressionNode = {
          kind: 'literal',
          literalKind: 'number',
          text: lit.value.substring(1),
          range: lit.range,
        };
        left = { kind: 'binary', op: signed, left, right, text: this.textSince(mark), range: this.rangeSince(mark) };
        continue;
      }
      break;
    }
    return left;
  }

  private term(): ExpressionNode | null {
    const c = this.c;
    const mark = c.mark();
    let left = this.power();
    if (!left) return null;
    while ((c.isOperator('*') && !this.atPowerOperator()) || c.isOperator('/')) {
      const op = c.advance().value as '*' | '/';
      const right = this.power();
      if (!right) break;
      left = { kind: 'binary', op, left, right, text: this.textSince(mark), range: this.rangeSince(mark) };
    }
    return left;
  }

  private atPowerOperator(): boolean {
    return this.c.isOperator('*') && this.c.isOperator('*', 1) && this.c.adjacentToPrevious(1);
  }

  private power(): ExpressionNode | null {
    const c = this.c;
    const mark = c.mark();
    const base = this.unary();
    if (!base) return null;
    if (this.atPowerOperator()) {
      c.advance();
      c.advance();
      const exponent = this.power();
      if (exponent) {
        return { kind: 'binary', op: '**', left: base, right: exponent, text: this.textSince(mark), range: this.rangeSince(mark) };
      }
    }
    return base;
  }

  private unary(): ExpressionNode | null {
    const c = this.c;
    const mark = c.mark();
    if (c.isOperator('+') || c.isOperator('-')) {
      const op = c.advance().value as '+' | '-';
      const operand = this.primary();
      if (!operand) {
        c.reset(mark);
        return null;
      }
      return { kind: 'unary', op, operand, text: this.textSince(mark), range: this.rangeSince(mark) };
    }
    return this.primary();
  }

  private primary(): ExpressionNode | null {
    const c = this.c;
    if (c.isPunct('(')) {
      const mark = c.mark();
      c.advance();
      const inner = this.arith();
      if (inner && c.acceptPunct(')')) return inner;
      c.reset(mark);
      return null;
    }
    return this.operand();
  }

  // -------------------------------------------------------------------------
  // Conditions
  // -------------------------------------------------------------------------

  condition(): ConditionNode | null {
    return this.orCondition();
  }

  private orCondition(): ConditionNode | null {
    const c = this.c;
    const mark = c.mark();
    let left = this.andCondition(false);
    if (!left) return null;
    while (c.matchWord('OR')) {
      const save = c.mark();
      c.advance();
      const right = this.andCondition(true);
      if (!right) {
        c.reset(save);
        break;
      }
      left = { kind: 'compound', op: 'OR', left, right, text: this.textSince(mark), range: this.rangeSince(mark) };
    }
    return left;
  }

  private andCondition(afterConnector: boolean): ConditionNode | null {
    const c = this.c;
    const mark = c.mark();
    let left = this.notCondition(afterConnector);
    if (!left) return null;
    while (c.matchWord('AND')) {
      const save = c.mark();
      c.advance();
      const right = this.notCondition(true);
      if (!right) {
        c.reset(save);
        break;
      }
      left = { kind: 'compound', op: 'AND', left, right, text: this.textSince(mark), range: this.rangeSince(mark) };
    }
    return left;
  }

  private notCondition(afterConnector: boolean): ConditionNode | null {
    const c = this.c;
    if (c.matchWord('NOT')) {
      const mark = c.mark();
      c.advance();
      const operand = this.notCondition(afterConnector);
      if (!operand) {
        c.reset(mark);
        return null;
      }
      return { kind: 'not', operand, text: this.textSince(mark), range: this.rangeSince(mark) };
    }
    return this.primaryCondition(afterConnector);
  }

  private primaryCondition(afterConnector: boolean): ConditionNode | null {
    const c = this.c;
    const mark = c.mark();

    // A parenthesised condition. When the closing parenthesis is followed by a
    // relational operator the parentheses belonged to an arithmetic expression.
    if (c.isPunct('(')) {
      c.advance();
      const inner = this.orCondition();
      if (inner && c.acceptPunct(')') && !this.atRelationalStart() && !this.atArithOperator()) {
        return inner;
      }
      c.reset(mark);
    }

    // Abbreviated relation with an inherited subject: "AND < 10"
    if (afterConnector && this.atRelationalOperatorToken()) {
      const rel = this.relationalTail(null, mark);
      if (rel) return rel;
      c.reset(mark);
    }

    const left = this.arith();
    if (!left) {
      c.reset(mark);
      return null;
    }

    const afterLeft = c.mark();
    if (this.atRelationalStart()) {
      const rel = this.relationalTail(left, mark);
      if (rel) return rel;
      c.reset(afterLeft);
    }

    // Class and sign conditions: A IS [NOT] NUMERIC / POSITIVE
    const testMark = c.mark();
    c.acceptWord('IS');
    const negated = !!c.acceptWord('NOT');
    if (c.isWord() && CLASS_NAMES.has(c.up())) {
      const className = c.advance().value.toUpperCase();
      return { kind: 'class', subject: left, className, negated, text: this.textSince(mark), range: this.rangeSince(mark) };
    }
    if (c.isWord() && SIGN_NAMES.has(c.up())) {
      const sign = c.advance().value.toUpperCase() as 'POSITIVE' | 'NEGATIVE' | 'ZERO';
      return { kind: 'sign', subject: left, sign, negated, text: this.textSince(mark), range: this.rangeSince(mark) };
    }
    c.reset(testMark);

    // No operator: an abbreviated literal operand, or a condition name.
    if (afterConnector && left.kind === 'literal') {
      return {
        kind: 'relation',
        left: null,
        operator: null,
        negated: false,
        right: left,
        abbreviated: true,
        text: this.textSince(mark),
        range: this.rangeSince(mark),
      };
    }
    return { kind: 'condition-name', name: left, text: this.textSince(mark), range: this.rangeSince(mark) };
  }

  private atArithOperator(): boolean {
    const c = this.c;
    return c.isOperator('+') || c.isOperator('-') || c.isOperator('*') || c.isOperator('/');
  }

  private atRelationalOperatorToken(): boolean {
    const c = this.c;
    if (c.isOperator('=') || c.isOperator('<') || c.isOperator('>')) return true;
    return this.atRelationalWord(0);
  }

  private atRelationalWord(offset: number): boolean {
    const c = this.c;
    if (!c.isWord(offset)) return false;
    const up = c.up(offset);
    if (up === 'EQUAL' || up === 'GREATER' || up === 'LESS') return true;
    // "IS NOT NUMERIC" is a class test, "IS NOT = 3" a relation.
    return false;
  }

  /** True when a relational operator, possibly preceded by IS and/or NOT, follows. */
  private atRelationalStart(): boolean {
    const c = this.c;
    let o = 0;
    if (c.matchWord('IS', o)) o++;
    if (c.matchWord('NOT', o)) o++;
    if (c.peek(o).type === TokenType.Operator && ['=', '<', '>'].includes(c.peek(o).value)) return true;
    return this.atRelationalWord(o);
  }

  /** Parse "[IS] [NOT] relop arith" after the subject has been consumed. */
  private relationalTail(left: ExpressionNode | null, mark: number): ConditionNode | null {
    const c = this.c;
    c.acceptWord('IS');
    let negated = !!c.acceptWord('NOT');
    let operator: RelationalOperator | null = null;

    if (c.peek().type === TokenType.Operator) {
      const v = c.peek().value;
      if (v === '=') {
        c.advance();
        operator = '=';
      } else if (v === '>' || v === '<') {
        c.advance();
        if (c.isOperator('=')) {
          c.advance();
          operator = v === '>' ? '>=' : '<=';
        } else if (v === '<' && c.isOperator('>')) {
          c.advance();
          operator = '<>';
        } else {
          operator = v;
        }
      }
    } else if (c.isWord()) {
      const up = c.up();
      if (up === 'EQUAL') {
        c.advance();
        c.acceptWord('TO');
        operator = '=';
      } else if (up === 'GREATER' || up === 'LESS') {
        c.advance();
        c.acceptWord('THAN');
        operator = up === 'GREATER' ? '>' : '<';
        if (c.matchWord('OR') && c.matchWord('EQUAL', 1)) {
          c.advance();
          c.advance();
          c.acceptWord('TO');
          operator = up === 'GREATER' ? '>=' : '<=';
        }
      }
    }
    if (!operator) return null;

    // "NOT <>" and the like normalise to the positive operator
    if (operator === '<>' && negated) {
      operator = '=';
      negated = false;
    }

    const right = this.arith();
    if (!right) return null;
    return {
      kind: 'relation',
      left,
      operator,
      negated,
      right,
      abbreviated: left === null,
      text: this.textSince(mark),
      range: this.rangeSince(mark),
    };
  }
}

/** atOperandBoundary for the token at an offset. */
function atOperandBoundaryAt(c: Cursor, offset: number): boolean {
  const saved = c.pos;
  c.pos += offset;
  const result = atOperandBoundary(c);
  c.pos = saved;
  return result;
}
