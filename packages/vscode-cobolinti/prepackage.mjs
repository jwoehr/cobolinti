/**
 * prepackage.mjs
 *
 * Vendors the cobolinti-lsp server and its runtime dependencies into the
 * server/ directory so the .vsix is fully self-contained.
 *
 * Run automatically via:  npm run package
 * Run manually:           node prepackage.mjs
 */

import { cpSync, mkdirSync, existsSync, rmSync, realpathSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const SERVER_OUT = resolve(__dirname, "server");
const LSP_DIST = resolve(__dirname, "../cobolinti-lsp/dist");
// In a workspace, deps are hoisted to the workspace root node_modules.
// Use realpathSync to resolve any symlinks before copying.
const WORKSPACE_NM = resolve(__dirname, "../../node_modules");

// Runtime deps needed by server.js — name → what to copy from node_modules.
// For workspace-symlinked packages we copy only the dist/ subdirectory to
// avoid bundling test files, source maps, and dev config.
const RUNTIME_DEPS = [
  { name: "vscode-languageserver",              distOnly: false },
  { name: "vscode-languageserver-textdocument", distOnly: false },
  { name: "vscode-languageserver-protocol",     distOnly: false },
  { name: "vscode-languageserver-types",        distOnly: false },
  { name: "vscode-jsonrpc",                     distOnly: false },
  { name: "cobolinti",                          distOnly: true  }, // workspace symlink — copy dist only
];

// cpSync options: always dereference symlinks so workspace symlinks are followed.
const CP_OPTS = { recursive: true, dereference: true };

// ---------------------------------------------------------------------------

console.log("prepackage: clearing server/");
if (existsSync(SERVER_OUT)) rmSync(SERVER_OUT, { recursive: true });
mkdirSync(SERVER_OUT, { recursive: true });

console.log("prepackage: copying server dist →", SERVER_OUT);
cpSync(LSP_DIST, SERVER_OUT, CP_OPTS);

// Copy the LSP package's package.json into server/ so Node knows it is
// an ES module ("type":"module"). Without this, server.js — which uses
// top-level import statements — is loaded as CommonJS and crashes silently.
const lspPkgJson = resolve(__dirname, "../cobolinti-lsp/package.json");
cpSync(lspPkgJson, resolve(SERVER_OUT, "package.json"), CP_OPTS);

const nmOut = resolve(SERVER_OUT, "node_modules");
mkdirSync(nmOut, { recursive: true });

for (const { name, distOnly } of RUNTIME_DEPS) {
  // Resolve through any symlink to get the real directory
  let src = resolve(WORKSPACE_NM, name);
  try { src = realpathSync(src); } catch { /* not a symlink, fine */ }

  if (!existsSync(src)) {
    console.error(`prepackage: ERROR — cannot find ${name} in ${WORKSPACE_NM}`);
    process.exit(1);
  }

  const dst = resolve(nmOut, name);

  if (distOnly) {
    // For workspace packages: copy the full package dir but only include
    // package.json + dist/ — enough for Node's module resolution to work.
    mkdirSync(dst, { recursive: true });
    // Copy package.json
    cpSync(resolve(src, "package.json"), resolve(dst, "package.json"), CP_OPTS);
    // Copy dist/
    const distSrc = resolve(src, "dist");
    if (existsSync(distSrc)) {
      cpSync(distSrc, resolve(dst, "dist"), CP_OPTS);
      console.log(`prepackage: vendoring ${name} (dist only)`);
    } else {
      console.error(`prepackage: ERROR — ${name}/dist not found — run npm run build in packages/cobolinti first`);
      process.exit(1);
    }
  } else {
    console.log(`prepackage: vendoring ${name}`);
    cpSync(src, dst, CP_OPTS);
  }
}

console.log("prepackage: done — server/ is ready for packaging.");
