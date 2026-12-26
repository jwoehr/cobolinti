/**
 * Rule: no-qcmdexc-dynamic
 *
 * CALL 'QCMDEXC' (and CALL 'SYSTEM') runs a CL command from a character string.
 * When the string is held in a variable it is assembled at run time, and any
 * part of it that comes from user input, a file or a parameter lets the caller
 * run commands with the authority of the program. Such calls need the content
 * of the string to be validated, or the work to be done with an API or a CL
 * program instead.
 *
 * Detection: a CALL whose target literal is QCMDEXC or SYSTEM (an optional
 * library qualifier such as QSYS/ is ignored) and whose first USING argument is
 * a data name rather than a literal. A call with a literal command is not
 * reported.
 */

import {
  AstNode,
  CallStatementNode,
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  Token,
  TokenType,
} from '../types.js';
import { walkUnit } from '../walker.js';

const COMMAND_PROGRAMS = new Set(['QCMDEXC', 'SYSTEM']);
/** Words of a USING phrase that precede an argument without being one. */
const PASSING_WORDS = new Set(['BY', 'REFERENCE', 'CONTENT', 'VALUE']);

function isBefore(a: { line: number; column: number }, b: { line: number; column: number }): boolean {
  return a.line < b.line || (a.line === b.line && a.column < b.column);
}

/** The first argument after USING in the CALL statement, or undefined when there is none. */
function firstUsingArgument(tokens: Token[], call: CallStatementNode): Token | undefined {
  const inCall = tokens.filter(t =>
    !isBefore(t.range.start, call.range.start) && isBefore(t.range.start, call.range.end));
  const using = inCall.findIndex(t => t.value.toUpperCase() === 'USING'
    && (t.type === TokenType.Identifier || t.type === TokenType.Keyword));
  if (using < 0) return undefined;
  return inCall.slice(using + 1).find(t =>
    (t.type === TokenType.Literal || t.type === TokenType.Identifier || t.type === TokenType.Keyword)
    && !PASSING_WORDS.has(t.value.toUpperCase()));
}

export const noQcmdexcDynamicRule: LintRule = {
  id: 'no-qcmdexc-dynamic',
  description: "Flag CALL 'QCMDEXC' and CALL 'SYSTEM' with a command string held in a variable.",
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    const tokens = unit.tokens ?? [];
    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type !== NodeType.CallStatement) return;
      const call = stmt as CallStatementNode;
      if (!call.isStatic) return;
      const program = call.target.toUpperCase().split('/').pop() ?? '';
      if (!COMMAND_PROGRAMS.has(program)) return;
      const arg = firstUsingArgument(tokens, call);
      if (!arg || arg.type === TokenType.Literal) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `CALL '${program}' runs the command held in "${arg.value.toUpperCase()}", which is built at run time. Validate every part of it that comes from outside the program, or use an API instead.`,
        range: stmt.range,
      });
    });
    return diagnostics;
  },
};
