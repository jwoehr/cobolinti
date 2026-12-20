/**
 * vscode-cobolinti — VS Code extension entry point.
 *
 * Launches the cobolinti-lsp stdio server as a child process and connects a
 * LanguageClient to it. All diagnostic rendering is handled by VS Code's
 * built-in LSP client infrastructure.
 *
 * TODO (Phase 3):
 *   - read workspace configuration and pass to the server via
 *     workspace/configuration pull-model
 *   - contribute snippets for common COBOL patterns
 *   - add "Restart LSP Server" command to the command palette
 */

import * as path from "path";
import { workspace, ExtensionContext } from "vscode";
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";

let client: LanguageClient | undefined;

export function activate(context: ExtensionContext): void {
  // The server binary is vendored into this extension under server/server.js
  // by the prepackage script (npm run prepackage), which copies the compiled
  // cobolinti-lsp dist into that directory before vsce packages the .vsix.
  // In a full monorepo checkout the same path resolves correctly because the
  // prepackage script is run before `code --extensionDevelopmentPath` as well.
  const serverModule = context.asAbsolutePath(
    path.join("server", "server.js")
  );

  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.stdio },
    debug: {
      module: serverModule,
      transport: TransportKind.stdio,
      // Add --inspect-brk to debug the server process itself:
      // options: { execArgv: ["--nolazy", "--inspect-brk=6009"] },
    },
  };

  const clientOptions: LanguageClientOptions = {
    // Match all language IDs that COBOL extensions register for IBM i files.
    // bitlang.cobol uses "ILECOBOL" for .cblle/.sqlcblle and "COBOL" for .cbl.
    // We also match by glob pattern so the selector works regardless of which
    // language extension (if any) is installed alongside us.
    documentSelector: [
      { scheme: "file", language: "cobol" },
      { scheme: "file", language: "COBOL" },
      { scheme: "file", language: "ILECOBOL" },
      { scheme: "file", pattern: "**/*.cblle" },
      { scheme: "file", pattern: "**/*.CBLLE" },
      { scheme: "file", pattern: "**/*.sqlcblle" },
      { scheme: "file", pattern: "**/*.SQLCBLLE" },
    ],
    synchronize: {
      fileEvents: workspace.createFileSystemWatcher("**/*.{cblle,sqlcblle,cbl,cob}"),
    },
  };

  client = new LanguageClient(
    "cobolinti",
    "cobolinti — IBM i COBOL Linter",
    serverOptions,
    clientOptions
  );

  client.start();
  context.subscriptions.push(client);
}

export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}
