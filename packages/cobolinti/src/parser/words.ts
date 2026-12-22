/**
 * Shared COBOL word sets for the parsers. The lexer's KEYWORDS set is advisory;
 * these sets are what the parser uses to decide where a statement or an operand
 * list ends.
 */

import { Cursor } from './cursor.js';
import { TokenType } from '../types.js';

/** Verbs the parser handles with a dedicated or structured path. */
export const STRUCTURED_VERBS = new Set([
  'ACCEPT', 'ADD', 'ALTER', 'CALL', 'CANCEL', 'CLOSE', 'COMMIT', 'COMPUTE',
  'CONTINUE', 'DELETE', 'DISPLAY', 'DIVIDE', 'EVALUATE', 'EXAMINE', 'EXIT',
  'GO', 'GOBACK', 'IF', 'INITIALIZE', 'INSPECT', 'JSON', 'MOVE', 'MULTIPLY',
  'OPEN', 'PERFORM', 'READ', 'RELEASE', 'RETURN', 'REWRITE',
  'ROLLBACK', 'SEARCH', 'SET', 'START', 'STOP', 'STRING', 'SUBTRACT',
  'UNSTRING', 'WRITE', 'XML',
]);

/**
 * Verbs that are consumed correctly but not modelled further. They are not
 * parse issues; the statement becomes a GenericStatement with its operands.
 */
export const OPAQUE_VERBS = new Set([
  'ALLOCATE', 'ENTER', 'ENTRY', 'FREE', 'GENERATE', 'INITIATE', 'INVOKE',
  'MERGE', 'RAISE', 'RESUME', 'SORT', 'SUPPRESS', 'TERMINATE', 'UNLOCK',
  'USE', 'VALIDATE',
]);

/** Scope terminators. Words like END-PARA are paragraph names, not terminators. */
export const SCOPE_TERMINATORS = new Set([
  'END-ACCEPT', 'END-ADD', 'END-CALL', 'END-COMPUTE', 'END-DELETE',
  'END-DISPLAY', 'END-DIVIDE', 'END-EVALUATE', 'END-EXEC', 'END-IF',
  'END-INVOKE', 'END-JSON', 'END-MULTIPLY', 'END-PERFORM', 'END-READ',
  'END-RETURN', 'END-REWRITE', 'END-SEARCH', 'END-START', 'END-STRING',
  'END-SUBTRACT', 'END-UNSTRING', 'END-WRITE', 'END-XML',
]);

export const FIGURATIVE_CONSTANTS = new Set([
  'ZERO', 'ZEROS', 'ZEROES', 'SPACE', 'SPACES', 'HIGH-VALUE', 'HIGH-VALUES',
  'LOW-VALUE', 'LOW-VALUES', 'QUOTE', 'QUOTES', 'NULL', 'NULLS',
]);

/** Phrase words that can never start an operand. */
export const PHRASE_WORDS = new Set([
  'AFTER', 'ALSO', 'AND', 'ARE', 'AT', 'BEFORE', 'BY', 'CONTENT',
  'CONVERTING', 'CORR', 'CORRESPONDING', 'DELIMITED', 'ELSE', 'END',
  'EQUAL', 'ERROR', 'EXCEPTION', 'EXTEND', 'FOR', 'FROM', 'GIVING',
  'GREATER', 'I-O', 'INPUT', 'INTO', 'INVALID', 'IS', 'KEY', 'LESS', 'NOT',
  'ON', 'OR', 'OTHER', 'OTHERS', 'OUTPUT', 'OVERFLOW', 'POINTER', 'REFERENCE',
  'REMAINDER', 'REPLACING', 'RETURNING', 'ROUNDED', 'SIZE', 'TALLYING',
  'THAN', 'THEN', 'THROUGH', 'THRU', 'TIMES', 'TO', 'UNTIL', 'UPON', 'USING',
  'VALUE', 'VARYING', 'WHEN', 'WITH',
]);

/** Words that start a relational operator or a class or sign test. */
export const CLASS_NAMES = new Set([
  'NUMERIC', 'ALPHABETIC', 'ALPHABETIC-LOWER', 'ALPHABETIC-UPPER',
]);

export const SIGN_NAMES = new Set(['POSITIVE', 'NEGATIVE', 'ZERO']);

/** True when the cursor is on the start of a statement. */
export function atStatementStart(c: Cursor): boolean {
  const t = c.peek();
  if (t.type === TokenType.ExecSql || t.type === TokenType.ExecCics) return true;
  if (!c.isWord()) return false;
  const up = c.up();
  if (up === 'NEXT') return c.matchWord('SENTENCE', 1);
  return STRUCTURED_VERBS.has(up) || OPAQUE_VERBS.has(up);
}

/** True when the cursor is on a word that must end an operand list. */
export function atOperandBoundary(c: Cursor): boolean {
  if (!c.isWord()) return false;
  const up = c.up();
  return SCOPE_TERMINATORS.has(up) || PHRASE_WORDS.has(up) || atStatementStart(c);
}
