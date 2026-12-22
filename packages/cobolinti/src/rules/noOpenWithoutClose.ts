/**
 * Rule: no-open-without-close
 *
 * Every file OPENed in a program should have a corresponding CLOSE somewhere
 * in the procedure division. On IBM i, an open data path (ODP) is scoped to
 * the program activation group; a file left open consumes system resources
 * and can cause file-in-use errors when the program is called repeatedly in
 * a long-running job or inside a service program.
 *
 * This rule collects all file names that appear in OPEN statements and all
 * file names that appear in CLOSE statements. Any name that is opened but
 * never closed produces a warning.
 *
 * Note: this is a static check — it cannot reason about conditional paths
 * (e.g. a CLOSE inside an IF). It is therefore 'info' by default to avoid
 * false positives in programs that intentionally close files only on certain
 * paths.
 */

import {
  AstNode,
  CloseStatementNode,
  CompilationUnit,
  Diagnostic,
  LintRule,
  NodeType,
  OpenStatementNode,
} from '../types.js';
import { walkUnit } from '../walker.js';

export const noOpenWithoutCloseRule: LintRule = {
  id: 'no-open-without-close',
  description: 'Warn when a file is OPENed but never CLOSEd in the procedure division.',
  defaultSeverity: 'warning',

  check(unit: CompilationUnit): Diagnostic[] {
    const diagnostics: Diagnostic[] = [];
    if (!unit.procedureDivision) return diagnostics;

    const opened = new Map<string, AstNode>(); // name → OPEN statement node
    const closed = new Set<string>();

    walkUnit(unit, stmt => {
      if (stmt.type === NodeType.OpenStatement) {
        for (const name of (stmt as OpenStatementNode).fileNames) {
          if (!opened.has(name)) opened.set(name, stmt);
        }
      } else if (stmt.type === NodeType.CloseStatement) {
        for (const name of (stmt as CloseStatementNode).fileNames) closed.add(name);
      }
    });

    for (const [name, openNode] of opened) {
      if (!closed.has(name)) {
        diagnostics.push({
          ruleId: this.id,
          severity: this.defaultSeverity,
          message: `File "${name}" is OPENed but never CLOSEd. On IBM i, unclosed files consume open data paths (ODPs) for the lifetime of the activation group.`,
          range: openNode.range,
        });
      }
    }

    return diagnostics;
  },
};
