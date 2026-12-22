/**
 * Shared helpers for the rules that check procedure names (paragraphs and
 * sections) against the PERFORM and GO TO statements that name them.
 */

import {
  CompilationUnit,
  GoToStatementNode,
  NodeType,
  ParagraphNode,
  PerformStatementNode,
  Range,
  SectionNode,
} from '../types.js';
import { walkUnit } from '../walker.js';

/** A procedure name used as the target of a PERFORM or GO TO. */
export interface TransferTarget {
  /** Uppercased procedure name. */
  name: string;
  /** The statement that names it. */
  range: Range;
}

/** The procedure names that PERFORM and GO TO statements refer to, in source order. */
export function collectTransferTargets(unit: CompilationUnit): TransferTarget[] {
  const targets: TransferTarget[] = [];
  walkUnit(unit, stmt => {
    if (stmt.type === NodeType.PerformStatement) {
      const perform = stmt as PerformStatementNode;
      if (perform.target) targets.push({ name: perform.target, range: perform.range });
      if (perform.thruTarget) targets.push({ name: perform.thruTarget, range: perform.range });
    } else if (stmt.type === NodeType.GoToStatement) {
      const goTo = stmt as GoToStatementNode;
      // A qualified name ("A OF B") is recorded as separate targets; do not guess.
      if (goTo.targets.some(t => t === 'OF' || t === 'IN')) return;
      for (const name of goTo.targets) targets.push({ name, range: goTo.range });
    }
  });
  return targets;
}

/** Every section and paragraph of the procedure division, in source order. */
export function procedureUnits(unit: CompilationUnit): Array<ParagraphNode | SectionNode> {
  const proc = unit.procedureDivision;
  if (!proc) return [];
  return [
    ...proc.paragraphs,
    ...proc.sections.flatMap(s => [s, ...s.paragraphs]),
  ];
}
