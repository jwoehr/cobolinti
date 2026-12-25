/**
 * Rule: no-io-without-handler
 *
 * A file I/O statement that can fail needs a way to report the failure to the
 * program. READ takes AT END or INVALID KEY; WRITE, REWRITE, DELETE and START
 * take INVALID KEY. The other way is a FILE STATUS clause on the file's SELECT
 * entry, which the program tests after the statement. Without either, a
 * failure ends the program with a runtime file error.
 *
 * This rule flags a READ, WRITE, REWRITE, DELETE or START statement that has
 * no matching phrase when its file has no FILE STATUS clause. It stays silent
 * when the program has a USE declarative, and when it cannot tell which file a
 * WRITE or REWRITE record belongs to.
 */

import {
  AstNode,
  CompilationUnit,
  DataItemNode,
  Diagnostic,
  GenericStatementNode,
  HandlerKind,
  LintRule,
  NodeType,
  Position,
} from '../types.js';
import { walkUnit } from '../walker.js';

/** The conditional phrases that count as handling a failure of each verb. */
const HANDLED_BY = new Map<string, readonly HandlerKind[]>([
  ['READ', ['AT END', 'INVALID KEY']],
  ['WRITE', ['INVALID KEY']],
  ['REWRITE', ['INVALID KEY']],
  ['DELETE', ['INVALID KEY']],
  ['START', ['INVALID KEY']],
]);

function isBefore(a: Position, b: Position): boolean {
  return a.line < b.line || (a.line === b.line && a.column <= b.column);
}

/** The file whose FD precedes the record in the FILE SECTION. */
export function fileOfRecord(unit: CompilationUnit, record: string): string | undefined {
  const data = unit.dataDivision;
  const item: DataItemNode | undefined = data?.fileSection.find(i => i.name.toUpperCase() === record);
  if (!item) return undefined;
  let owner: string | undefined;
  for (const fd of data?.fileDescriptions ?? []) {
    if (isBefore(fd.range.start, item.range.start)) owner = fd.name.toUpperCase();
  }
  return owner;
}

export const noIoWithoutHandlerRule: LintRule = {
  id: 'no-io-without-handler',
  description: 'Flag READ, WRITE, REWRITE, DELETE and START with no AT END / INVALID KEY phrase and no FILE STATUS.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    const withStatus = new Set<string>();
    for (const entry of unit.environmentDivision?.fileControl ?? []) {
      if (entry.fileStatus) withStatus.add(entry.name.toUpperCase());
    }

    let hasDeclarative = false;
    const candidates: GenericStatementNode[] = [];
    walkUnit(unit, (stmt: AstNode) => {
      if (stmt.type !== NodeType.GenericStatement) return;
      const generic = stmt as GenericStatementNode;
      if (generic.verb === 'USE') hasDeclarative = true;
      else if (HANDLED_BY.has(generic.verb)) candidates.push(generic);
    });
    if (hasDeclarative) return diagnostics;

    for (const stmt of candidates) {
      const operand = stmt.operands?.[0];
      if (!operand) continue;
      const file = stmt.verb === 'WRITE' || stmt.verb === 'REWRITE' ? fileOfRecord(unit, operand) : operand;
      if (!file || withStatus.has(file)) continue;
      const accepted = HANDLED_BY.get(stmt.verb)!;
      if ((stmt.handlers ?? []).some(h => accepted.includes(h.kind))) continue;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `${stmt.verb} on file "${file}" has no ${accepted.join(' or ')} phrase and the file has no FILE STATUS clause. A failure ends the program with a runtime file error.`,
        range: stmt.range,
      });
    }
    return diagnostics;
  },
};
