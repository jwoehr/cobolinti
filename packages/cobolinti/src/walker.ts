/**
 * AST walker for rules.
 *
 * Rules should not iterate paragraph.statements by hand: nested statements
 * (IF branches, inline PERFORM bodies, EVALUATE WHEN bodies and conditional
 * phrases such as AT END) are only reachable through the walker.
 */

import {
  AstNode,
  CompilationUnit,
  EvaluateStatementNode,
  IfStatementNode,
  NodeType,
  ParagraphNode,
  PerformStatementNode,
  ProcedureDivisionNode,
  SectionNode,
  StatementBase,
} from './types.js';

export interface WalkContext {
  /** The paragraph that contains the node, when it is inside one. */
  paragraph?: ParagraphNode;
  /** The section that contains the node, when it is inside one. */
  section?: SectionNode;
  /** The statement that contains the node, when it is nested. */
  parent?: AstNode;
  /** Nesting depth; top-level statements have depth 0. */
  depth: number;
}

export type StatementVisitor = (node: AstNode, context: WalkContext) => void;

/** The statements directly nested inside a statement, in source order. */
export function childStatements(node: AstNode): AstNode[] {
  const out: AstNode[] = [];
  switch (node.type) {
    case NodeType.IfStatement: {
      const n = node as IfStatementNode;
      out.push(...n.thenBranch, ...(n.elseBranch ?? []));
      break;
    }
    case NodeType.PerformStatement:
      out.push(...((node as PerformStatementNode).body ?? []));
      break;
    case NodeType.EvaluateStatement:
      for (const when of (node as EvaluateStatementNode).whens ?? []) out.push(...when.body);
      break;
    default:
      break;
  }
  for (const handler of (node as StatementBase).handlers ?? []) out.push(...handler.body);
  return out;
}

/** Visit statements depth-first, parents before children. */
export function walkStatements(
  statements: AstNode[],
  visitor: StatementVisitor,
  context: Omit<WalkContext, 'depth'> & { depth?: number } = {},
): void {
  const depth = context.depth ?? 0;
  for (const stmt of statements) {
    visitor(stmt, { ...context, depth });
    const children = childStatements(stmt);
    if (children.length > 0) {
      walkStatements(children, visitor, { ...context, parent: stmt, depth: depth + 1 });
    }
  }
}

/** Every paragraph of the procedure division: top-level ones first, then those inside sections. */
export function collectParagraphs(proc: ProcedureDivisionNode): ParagraphNode[] {
  return [...proc.paragraphs, ...proc.sections.flatMap(s => s.paragraphs)];
}

/** Visit every statement of the procedure division, including nested ones and leading statements. */
export function walkProcedureDivision(proc: ProcedureDivisionNode, visitor: StatementVisitor): void {
  walkStatements(proc.leadingStatements ?? [], visitor);
  for (const para of proc.paragraphs) {
    walkStatements(para.statements, visitor, { paragraph: para });
  }
  for (const section of proc.sections) {
    walkStatements(section.leadingStatements ?? [], visitor, { section });
    for (const para of section.paragraphs) {
      walkStatements(para.statements, visitor, { paragraph: para, section });
    }
  }
}

/** Visit every statement of a compilation unit. Does nothing without a procedure division. */
export function walkUnit(unit: CompilationUnit, visitor: StatementVisitor): void {
  if (unit.procedureDivision) walkProcedureDivision(unit.procedureDivision, visitor);
}
