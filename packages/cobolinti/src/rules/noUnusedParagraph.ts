/**
 * Rule: no-unused-paragraph
 *
 * A paragraph or section that no statement can reach is dead code. Control
 * reaches a paragraph in one of three ways: a PERFORM or GO TO names it (or a
 * PERFORM ... THRU range spans it), another statement such as SORT ... INPUT
 * PROCEDURE names it, or control falls through from the paragraph above it.
 *
 * A paragraph is reported only when none of these applies. Falling through
 * counts only when the paragraph above is itself reachable and does not end in
 * STOP RUN, GOBACK or an unconditional GO TO. The first paragraph of the
 * program is the entry point. Declarative sections (those with a USE
 * statement) run implicitly and are skipped. A WHENEVER ... GO TO inside an
 * EXEC SQL block counts as a jump.
 *
 * COPY members are not expanded, so the rule stays silent when the procedure
 * division contains a COPY directive: the copybook may hold the caller.
 */

import {
  AstNode,
  CompilationUnit,
  Diagnostic,
  ExecSqlStatementNode,
  GenericStatementNode,
  GoToStatementNode,
  LintRule,
  NodeType,
  ParagraphNode,
  PerformStatementNode,
  SectionNode,
  StatementBase,
} from '../types.js';
import { hasCopyInProcedureDivision, walkStatements, walkUnit } from '../walker.js';
import { collectTransferTargets } from './procedureTargets.js';

interface FlowUnit {
  name: string;
  node: ParagraphNode | SectionNode;
  /** The section that contains a paragraph. */
  section?: SectionNode;
  statements: AstNode[];
}

/** True when control cannot continue past the last statement of the list. */
function endsControlFlow(statements: AstNode[]): boolean {
  const last = statements[statements.length - 1];
  if (!last) return false;
  if (last.type === NodeType.StopRunStatement || last.type === NodeType.GobackStatement) return true;
  if (last.type === NodeType.GoToStatement) {
    const goTo = last as GoToStatementNode;
    return !goTo.hasDepending && goTo.targets.length > 0;
  }
  return false;
}

function containsUse(statements: AstNode[]): boolean {
  let found = false;
  walkStatements(statements, stmt => {
    if (stmt.type === NodeType.GenericStatement && (stmt as GenericStatementNode).verb === 'USE') found = true;
  });
  return found;
}

/** Sections and paragraphs in source order, without declarative sections. */
function flowUnits(unit: CompilationUnit): FlowUnit[] {
  const proc = unit.procedureDivision!;
  const units: FlowUnit[] = proc.paragraphs.map(p => ({ name: p.name.toUpperCase(), node: p, statements: p.statements }));
  for (const section of proc.sections) {
    const leading = section.leadingStatements ?? [];
    const declarative = containsUse(leading) || section.paragraphs.some(p => containsUse(p.statements));
    if (declarative) continue;
    units.push({ name: section.name.toUpperCase(), node: section, statements: leading });
    for (const p of section.paragraphs) {
      units.push({ name: p.name.toUpperCase(), node: p, section, statements: p.statements });
    }
  }
  return units;
}

export const noUnusedParagraphRule: LintRule = {
  id: 'no-unused-paragraph',
  description: 'Flag paragraphs and sections that nothing performs, jumps to or falls through into.',
  defaultSeverity: 'info',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    const proc = unit.procedureDivision;
    if (!proc || hasCopyInProcedureDivision(unit)) return diagnostics;

    const units = flowUnits(unit);
    const indexesOf = (name: string): number[] =>
      units.flatMap((u, i) => (u.name === name ? [i] : []));

    // Names that a statement refers to.
    const referenced = new Set<number>();
    for (const target of collectTransferTargets(unit)) {
      for (const i of indexesOf(target.name)) referenced.add(i);
    }
    walkUnit(unit, stmt => {
      for (const name of (stmt as StatementBase).operands ?? []) {
        for (const i of indexesOf(name)) referenced.add(i);
      }
      if (stmt.type === NodeType.ExecSqlStatement) {
        for (const m of (stmt as ExecSqlStatementNode).body.matchAll(/\bGO\s*TO\s+([\w-]+)/gi)) {
          for (const i of indexesOf(m[1].toUpperCase())) referenced.add(i);
        }
        return;
      }
      if (stmt.type !== NodeType.PerformStatement) return;
      const perform = stmt as PerformStatementNode;
      if (!perform.target || !perform.thruTarget) return;
      const from = indexesOf(perform.target)[0];
      const to = indexesOf(perform.thruTarget)[0];
      if (from === undefined || to === undefined) return;
      for (let i = from; i <= to; i++) referenced.add(i);
    });

    // Reachability: referenced, or falling through from a reachable unit.
    let falls = !endsControlFlow(proc.leadingStatements ?? []);
    const unreachedSections = new Set<SectionNode>();
    units.forEach((u, i) => {
      const reached = referenced.has(i) || falls;
      falls = reached && !endsControlFlow(u.statements);
      if (reached) return;
      const isSection = u.node.type === NodeType.Section;
      if (isSection) unreachedSections.add(u.node as SectionNode);
      else if (u.section && unreachedSections.has(u.section)) return;
      diagnostics.push({
        ruleId: this.id,
        severity: this.defaultSeverity,
        message: `${isSection ? 'Section' : 'Paragraph'} "${u.node.name}" is never performed, jumped to or fallen into.`,
        range: u.node.range,
      });
    });
    return diagnostics;
  },
};
