/**
 * prepackage.mjs
 *
 * Vendors the cobolinti-lsp server and its runtime dependencies into the
 * server/ directory so the .vsix is fully self-contained.
 *
 * Run automatically via:  npm run package
 * Run manually:           node prepackage.mjs
 */

import { cpSync, mkdirSync, existsSync, rmSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

const SERVER_OUT = resolve(__dirname, "server");
const LSP_DIST = resolve(__dirname, "../cobolinti-lsp/dist");
// In a workspace, all deps are hoisted to the workspace root node_modules.
const WORKSPACE_NM = resolve(__dirname, "../../node_modules");

// Runtime deps needed by server.js
const RUNTIME_DEPS = [
  "vscode-languageserver",
  "vscode-languageserver-textdocument",
  "vscode-languageserver-protocol",
  "vscode-languageserver-types",
  "vscode-jsonrpc",
  "cobolinti",
];

// ---------------------------------------------------------------------------

console.log("prepackage: clearing server/");
if (existsSync(SERVER_OUT)) rmSync(SERVER_OUT, { recursive: true });
mkdirSync(SERVER_OUT, { recursive: true });

console.log("prepackage: copying server dist →", SERVER_OUT);
cpSync(LSP_DIST, SERVER_OUT, { recursive: true });

const nmOut = resolve(SERVER_OUT, "node_modules");
mkdirSync(nmOut, { recursive: true });

for (const dep of RUNTIME_DEPS) {
  const src = resolve(WORKSPACE_NM, dep);
  const dst = resolve(nmOut, dep);
  if (!existsSync(src)) {
    console.error(`prepackage: ERROR — cannot find ${dep} in ${WORKSPACE_NM}`);
    process.exit(1);
  }
  console.log(`prepackage: vendoring ${dep}`);
  cpSync(src, dst, { recursive: true });
}

// cobolinti also needs its own transitive deps (none beyond Node built-ins),
// but its dist/rules/ subdirectory must be present — cpSync covers it above.

console.log("prepackage: done — server/ is ready for packaging.");
