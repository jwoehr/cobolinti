#!/usr/bin/env node
/**
 * cobolinti-lsp — stdio Language Server Protocol server for IBM i COBOL.
 *
 * Transport: stdio (compatible with VS Code LanguageClient and most LSP clients).
 *
 * Lifecycle:
 *   initialize        → declare capabilities (full-document sync)
 *   textDocument/didOpen    → lint and publish diagnostics
 *   textDocument/didChange  → lint and publish diagnostics
 *   textDocument/didClose   → clear diagnostics
 *
 * TODO (Phase 2):
 *   - honour client workspace configuration (rules, defaultFormat, copybookPaths)
 *   - incremental sync (TextDocumentSyncKind.Incremental)
 *   - hover / go-to-definition stubs
 */

import {
  createConnection,
  TextDocuments,
  ProposedFeatures,
  InitializeParams,
  InitializeResult,
  TextDocumentSyncKind,
  Diagnostic,
  DiagnosticSeverity,
} from "vscode-languageserver/node.js";

import { TextDocument } from "vscode-languageserver-textdocument";

import { Linter } from "cobolinti";
import type { Diagnostic as CobolintiDiagnostic } from "cobolinti";

// ---------------------------------------------------------------------------
// Connection + document manager
// ---------------------------------------------------------------------------

// Pass ProposedFeatures.all first, then the stdio streams explicitly.
// createConnection auto-detects transport from argv only when no streams are
// given; spawning via child_process.spawn() does not set argv flags, so we
// wire stdin/stdout directly to be safe in all hosting scenarios.
const connection = createConnection(ProposedFeatures.all, process.stdin, process.stdout);
const documents = new TextDocuments(TextDocument);

// ---------------------------------------------------------------------------
// Severity mapping: cobolinti → LSP
// ---------------------------------------------------------------------------

function toLspSeverity(
  s: CobolintiDiagnostic["severity"]
): DiagnosticSeverity {
  switch (s) {
    case "error":
      return DiagnosticSeverity.Error;
    case "warning":
      return DiagnosticSeverity.Warning;
    case "info":
      return DiagnosticSeverity.Information;
    case "hint":
      return DiagnosticSeverity.Hint;
  }
}

// ---------------------------------------------------------------------------
// Lint a TextDocument and push diagnostics to the client
// ---------------------------------------------------------------------------

const linter = new Linter();

function validateDocument(document: TextDocument): void {
  const result = linter.lintSource(document.getText(), document.uri);

  const lspDiagnostics: Diagnostic[] = result.diagnostics.map((d) => ({
    range: {
      // cobolinti Range positions are already zero-based — map directly to LSP.
      start: { line: d.range.start.line, character: d.range.start.column },
      end: { line: d.range.end.line, character: d.range.end.column },
    },
    severity: toLspSeverity(d.severity),
    source: "cobolinti",
    code: d.ruleId,
    message: d.message,
  }));

  connection.sendDiagnostics({ uri: document.uri, diagnostics: lspDiagnostics });
}

// ---------------------------------------------------------------------------
// LSP lifecycle handlers
// ---------------------------------------------------------------------------

connection.onInitialize((_params: InitializeParams): InitializeResult => {
  return {
    capabilities: {
      textDocumentSync: TextDocumentSyncKind.Full,
      codeActionProvider: false,
    },
  };
});

documents.onDidOpen((e) => validateDocument(e.document));
documents.onDidChangeContent((e) => validateDocument(e.document));
documents.onDidClose((e) =>
  connection.sendDiagnostics({ uri: e.document.uri, diagnostics: [] })
);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

documents.listen(connection);
connection.listen();
