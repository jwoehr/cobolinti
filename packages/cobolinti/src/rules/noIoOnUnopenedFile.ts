/**
 * Rule: no-io-on-unopened-file
 *
 * READ, WRITE, REWRITE, DELETE, START and CLOSE need an open file. A file that
 * the program never OPENs fails at run time with a file-status error (or ends
 * the program when the file has no FILE STATUS clause).
 *
 * This rule collects the files named in OPEN statements and flags an I/O
 * statement or CLOSE on a file of the FILE-CONTROL paragraph that no OPEN names.
 * It is a static check and does not follow control flow. It stays silent when a
 * COPY directive appears in the procedure division, because the OPEN may be in
 * a copy member. A WRITE or REWRITE names a record; the record is resolved to
 * its file, and the statement is skipped when that is not possible.
 */

import {
  AstNode,
  CloseStatementNode,
  CompilationUnit,
  Diagnostic,
  GenericStatementNode,
  LintRule,
  NodeType,
  OpenStatementNode,
} from '../types.js';
import { hasCopyInProcedureDivision, walkUnit } from '../walker.js';
import { fileOfRecord } from './noIoWithoutHandler.js';

const IO_VERBS = new Set(['READ', 'WRITE', 'REWRITE', 'DELETE', 'START']);

export const noIoOnUnopenedFileRule: LintRule = {
  id: 'no-io-on-unopened-file',
  description: 'Flag READ, WRITE, REWRITE, DELETE, START and CLOSE on a file that no OPEN statement names.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision || hasCopyInProcedureDivision(unit)) return diagnostics;

    const known = new Set((unit.environmentDivision?.fileControl ?? []).map(e => e.name.toUpperCase()));
    if (known.size === 0) return diagnostics;

    const opened = new Set<string>();
    const uses: Array<{ stmt: AstNode; verb: string; file: string }> = [];

    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type === NodeType.OpenStatement) {
        for (const name of (stmt as OpenStatementNode).fileNames) opened.add(name);
      } else if (stmt.type === NodeType.CloseStatement) {
        for (const file of (stmt as CloseStatementNode).fileNames) uses.push({ stmt, verb: 'CLOSE', file });
      } else if (stmt.type === NodeType.GenericStatement) {
        const generic = stmt as GenericStatementNode;
        const operand = generic.operands?.[0];
        if (generic.recovered || !operand || !IO_VERBS.has(generic.verb)) return;
        const file = generic.verb === 'WRITE' || generic.verb === 'REWRITE' ? fileOfRecord(unit, operand) : operand;
        if (file) uses.push({ stmt, verb: generic.verb, file });
      }
    });

    for (const { stmt, verb, file } of uses) {
      if (!known.has(file) || opened.has(file)) continue;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `${verb} on file "${file}", which no OPEN statement names. The file must be open for the statement to succeed.`,
        range: stmt.range,
      });
    }
    return diagnostics;
  },
};
