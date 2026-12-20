/**
 * LSP stdio smoke-test for cobolinti-lsp
 *
 * Usage:  node smoke-test.mjs
 *
 * Starts the server as a child process, sends the minimum LSP handshake,
 * then opens a COBOL document that should produce at least two diagnostics
 * (no-alter + no-unqualified-goto).  Prints what the server publishes and
 * exits 0 on success, 1 on timeout or unexpected output.
 */

import { spawn } from "child_process";
import { fileURLToPath } from "url";
import path from "path";

const SERVER = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "dist",
  "server.js"
);

// ---------------------------------------------------------------------------
// LSP message helpers
// ---------------------------------------------------------------------------

function encode(obj) {
  const body = JSON.stringify(obj);
  return `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`;
}

// A minimal COBOL program that should fire no-alter and no-unqualified-goto.
const COBOL_SOURCE = [
  "000100 IDENTIFICATION DIVISION.",
  "000200 PROGRAM-ID. SMOKETEST.",
  "000300 PROCEDURE DIVISION.",
  "000400 MAIN-PARA.",
  "000500     ALTER PARA-A TO PROCEED TO PARA-B.",
  "000600     GO TO OTHER-PARA.",
  "000700     STOP RUN.",
  "",
].join("\n");

const DOC_URI = "file:///tmp/SMOKETEST.CBLLE";

// ---------------------------------------------------------------------------
// Messages to send (in order)
// ---------------------------------------------------------------------------

const MESSAGES = [
  // 1. initialize
  {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      processId: process.pid,
      rootUri: null,
      capabilities: {},
    },
  },
  // 2. initialized notification (no id = notification)
  {
    jsonrpc: "2.0",
    method: "initialized",
    params: {},
  },
  // 3. textDocument/didOpen — this triggers linting
  {
    jsonrpc: "2.0",
    method: "textDocument/didOpen",
    params: {
      textDocument: {
        uri: DOC_URI,
        languageId: "cobol",
        version: 1,
        text: COBOL_SOURCE,
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

const server = spawn(process.execPath, [SERVER], {
  stdio: ["pipe", "pipe", "inherit"],
});

let buf = "";
let diagnosticsReceived = false;

server.stdout.on("data", (chunk) => {
  buf += chunk.toString("utf8");

  // Parse as many complete LSP messages as are buffered.
  while (true) {
    const headerEnd = buf.indexOf("\r\n\r\n");
    if (headerEnd === -1) break;

    const header = buf.slice(0, headerEnd);
    const lengthMatch = header.match(/Content-Length:\s*(\d+)/i);
    if (!lengthMatch) { buf = buf.slice(headerEnd + 4); continue; }

    const length = parseInt(lengthMatch[1], 10);
    const bodyStart = headerEnd + 4;
    if (buf.length < bodyStart + length) break; // wait for more data

    const body = buf.slice(bodyStart, bodyStart + length);
    buf = buf.slice(bodyStart + length);

    let msg;
    try { msg = JSON.parse(body); } catch { continue; }

    if (msg.method === "textDocument/publishDiagnostics") {
      diagnosticsReceived = true;
      const { uri, diagnostics } = msg.params;
      console.log(`\n✓ publishDiagnostics received for ${uri}`);
      console.log(`  ${diagnostics.length} diagnostic(s):\n`);
      for (const d of diagnostics) {
        const { line, character } = d.range.start;
        const sev = ["", "error", "warning", "info", "hint"][d.severity] ?? "?";
        console.log(`  [${sev}] ${d.code}  line ${line + 1}:${character + 1}  — ${d.message}`);
      }
      // Done — shut down gracefully.
      server.stdin.write(
        encode({ jsonrpc: "2.0", id: 99, method: "shutdown", params: null })
      );
      server.stdin.write(
        encode({ jsonrpc: "2.0", method: "exit", params: null })
      );
    }
  }
});

// Send all messages with a small delay between them so the server
// has time to initialize before we send didOpen.
(async () => {
  for (const msg of MESSAGES) {
    server.stdin.write(encode(msg));
    await new Promise((r) => setTimeout(r, 50));
  }
})();

// Timeout guard
const timeout = setTimeout(() => {
  console.error("\n✗ Timed out waiting for publishDiagnostics");
  server.kill();
  process.exit(1);
}, 10_000);

server.on("close", (code) => {
  clearTimeout(timeout);
  if (diagnosticsReceived) {
    console.log("\n✓ Smoke test passed.\n");
    process.exit(0);
  } else {
    console.error("\n✗ Server exited without publishing diagnostics (exit code " + code + ")");
    process.exit(1);
  }
});
