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
  // The server binary is bundled alongside this extension.
  // In development it lives in ../../cobolinti-lsp/dist/server.js relative to
  // this file; in a packaged .vsix it will be vendored into this package's
  // dist/ directory by the packaging script (TODO: add bundling step).
  const serverModule = context.asAbsolutePath(
    path.join("..", "cobolinti-lsp", "dist", "server.js")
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
    // Activate for COBOL files and common IBM i extensions.
    documentSelector: [
      { scheme: "file", language: "cobol" },
      { scheme: "file", pattern: "**/*.cblle" },
      { scheme: "file", pattern: "**/*.sqlcblle" },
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
