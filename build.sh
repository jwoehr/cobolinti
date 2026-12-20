#!/usr/bin/env bash
# build.sh — full from-scratch build of the cobolinti monorepo
#
# Steps:
#   1. Install all workspace dependencies (npm ci)
#   2. Build packages/cobolinti          (tsc)
#   3. Build packages/cobolinti-lsp      (tsc)
#   4. Build packages/vscode-cobolinti   (tsc)
#   5. Run prepackage.mjs                (vendors LSP server + deps into server/)
#   6. Package the .vsix                 (vsce package)
#
# Usage:
#   ./build.sh             — full build
#   ./build.sh --no-install  — skip npm ci (node_modules already up to date)
#   ./build.sh --no-test     — skip the test suite (default: tests are run after step 2)

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_TESTS=true
RUN_INSTALL=true

for arg in "$@"; do
  case "$arg" in
    --no-test)    RUN_TESTS=false ;;
    --no-install) RUN_INSTALL=false ;;
    *)
      echo "Unknown argument: $arg" >&2
      echo "Usage: $0 [--no-install] [--no-test]" >&2
      exit 1
      ;;
  esac
done

step() {
  echo ""
  echo "──────────────────────────────────────────"
  echo "  $*"
  echo "──────────────────────────────────────────"
}

cd "$REPO_ROOT"

# ---------------------------------------------------------------------------
# 1. Install dependencies
# ---------------------------------------------------------------------------
if $RUN_INSTALL; then
  step "1/6  Installing workspace dependencies (npm ci)"
  npm ci
else
  step "1/6  Skipping npm ci (--no-install)"
fi

# ---------------------------------------------------------------------------
# 2. Build cobolinti (core library + CLI)
# ---------------------------------------------------------------------------
step "2/6  Building packages/cobolinti"
npm run build --workspace=packages/cobolinti

if $RUN_TESTS; then
  step "2b   Running cobolinti tests"
  npm run test --workspace=packages/cobolinti
fi

# ---------------------------------------------------------------------------
# 3. Build cobolinti-lsp
# ---------------------------------------------------------------------------
step "3/6  Building packages/cobolinti-lsp"
npm run build --workspace=packages/cobolinti-lsp

# ---------------------------------------------------------------------------
# 4. Build vscode-cobolinti extension (TypeScript only)
# ---------------------------------------------------------------------------
step "4/6  Building packages/vscode-cobolinti"
npm run build --workspace=packages/vscode-cobolinti

# ---------------------------------------------------------------------------
# 5. prepackage — vendor LSP server + runtime deps into server/
# ---------------------------------------------------------------------------
step "5/6  Running prepackage.mjs (vendoring LSP server)"
node "$REPO_ROOT/packages/vscode-cobolinti/prepackage.mjs"

# ---------------------------------------------------------------------------
# 6. Package the .vsix
# ---------------------------------------------------------------------------
step "6/6  Packaging .vsix (vsce package)"
cd "$REPO_ROOT/packages/vscode-cobolinti"
npx vsce package

# ---------------------------------------------------------------------------
# Done
# ---------------------------------------------------------------------------
echo ""
echo "══════════════════════════════════════════"
VSIX=$(ls -1t "$REPO_ROOT"/packages/vscode-cobolinti/*.vsix 2>/dev/null | head -1)
if [[ -n "$VSIX" ]]; then
  echo "  Build complete."
  echo "  VSIX: $VSIX"
else
  echo "  Build complete (no .vsix found — check vsce output above)."
fi
echo "══════════════════════════════════════════"
echo ""
