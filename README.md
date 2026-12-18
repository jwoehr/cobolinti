# cobolinti

IBM i COBOL linter — static analysis and diagnostics for IBM i COBOL source files.

## Overview

`cobolinti` is an open-source linter for IBM i COBOL (ILE COBOL, formerly SAA/400 COBOL).
It fills a tooling gap: unlike z/OS COBOL, IBM i COBOL has no widely available static analysis
tool, linter, or language-server diagnostic provider.

The project is usable as:

- **A CLI tool** — lint `.cblle` / `.sqlcblle` / `.cbl` files in a CI/CD pipeline or from the terminal
- **A Node.js library** — integrate into VS Code extensions (e.g. Code for IBM i) or other tooling
- **An LSP server base** — the diagnostic output is LSP-compatible (future phase)

## Features

| Rule                        | Severity  | Description                                                                        |
| --------------------------- | --------- | ---------------------------------------------------------------------------------- |
| `no-alter`                  | warning   | Flags the obsolete `ALTER` statement                                               |
| `no-examine`                | warning   | Flags the obsolete `EXAMINE` verb (use `INSPECT` instead)                          |
| `no-level-77`               | info      | Flags level-77 data items; use level-01 elementary items instead                   |
| `no-unqualified-goto`       | warning   | Flags bare `GO TO` without `DEPENDING ON`                                          |
| `no-unused-working-storage` | info      | Reports unreferenced `WORKING-STORAGE` items                                       |
| `paragraph-too-long`        | info      | Reports paragraphs exceeding 50 statements (configurable via `options.max`)        |
| `require-stop-run`          | warning   | Checks that the program ends with `STOP RUN` or `GOBACK`                           |
| `sql-missing-sqlca`         | warning   | Checks that programs using `EXEC SQL` declare `SQLCA`                              |
| `dynamic-call-literal`      | info      | Flags `CALL identifier` (dynamic binding); prefer `CALL 'LITERAL'` on IBM i        |

## Installation

```sh
npm install -g cobolinti     # global CLI
npm install --save-dev cobolinti  # project devDependency
```

## CLI Usage

```sh
# Lint one or more files
cobolinti MYPGM.CBLLE

# Multiple files
cobolinti src/*.cblle

# JSON output (useful in CI)
cobolinti --format json MYPGM.CBLLE

# Free-format source
cobolinti --free MYPGM.CBLLE

# List all built-in rules
cobolinti --rules

# Use a config file
cobolinti --config .cobolinti.json MYPGM.CBLLE
```

### Example output

```text
MYPGM.CBLLE
  45:1          warning   Unqualified GO TO "OTHER-PARA" reduces readability.  [no-unqualified-goto]
  120:1         warning   ALTER statement is obsolete.  [no-alter]

0 error(s), 2 warning(s)
```

## Configuration

Create a `.cobolinti.json` file in your project root:

```json
{
  "defaultFormat": "Fixed",
  "copybookPaths": ["./copybooks", "./QCPYSRC"],
  "rules": {
    "no-alter": { "severity": "error" },
    "paragraph-too-long": { "severity": "warning", "options": { "max": 30 } },
    "no-unused-working-storage": { "severity": "warning" },
    "dynamic-call-literal": { "severity": "off" }
  }
}
```

Rules that support `options`:

| Rule                 | Option | Type   | Default | Description                                  |
| -------------------- | ------ | ------ | ------- | -------------------------------------------- |
| `paragraph-too-long` | `max`  | number | `50`    | Maximum number of statements per paragraph   |

### Rule severity values

| Value       | Meaning                                |
| ----------- | -------------------------------------- |
| `"error"`   | Exit code 1; shown as error in editors |
| `"warning"` | Exit code 0; shown as warning          |
| `"info"`    | Exit code 0; shown as information      |
| `"hint"`    | Exit code 0; shown as hint             |
| `"off"`     | Rule disabled                          |

## Library API

```typescript
import { Linter, SourceFormat } from 'cobolinti';

const linter = new Linter({
  defaultFormat: SourceFormat.Fixed,
  rules: {
    'no-alter': { severity: 'error' },
  },
});

// Lint a string
const result = linter.lintSource(cobolSource, 'MYPGM.CBLLE');
console.log(result.diagnostics);

// Lint a file on disk
const fileResult = await linter.lintFile('./src/MYPGM.CBLLE');
```

### Pipeline access

```typescript
import { tokenize, preprocess, parse } from 'cobolinti';

// Individual pipeline stages
const { tokens, finalFormat, processOptions } = tokenize(source);
const pre = preprocess(tokens, processOptions, finalFormat);
const ast = parse(pre.tokens, pre.sourceFormat, pre.processOptions);
```

## IBM i Source Formats

cobolinti supports both IBM i COBOL source formats:

| Format              | Description                                            |
| ------------------- | ------------------------------------------------------ |
| **Fixed** (default) | Columns 1–6 sequence, col 7 indicator, cols 8–72 code  |
| **Free**            | No column significance; full line available            |

Format switches (`>>FREE` / `>>FIXED`) within a source file are handled automatically.

The IBM i `PROCESS` statement (compiler directives on the first line) is parsed
and its options are available in the AST.

## Project Structure

```text
src/
  types.ts           Core AST, token, and diagnostic types
  lexer.ts           Tokenizer (fixed/free format, PROCESS, EXEC SQL)
  preprocessor.ts    COPY directive recording, comment/sequence stripping
  parser.ts          Heuristic parser → CompilationUnit AST
  linter.ts          Orchestrator (lex → preprocess → parse → rules)
  cli.ts             CLI entry point
  index.ts           Public API exports
  rules/
    index.ts              Rule registry
    noAlter.ts
    noExamine.ts
    noLevel77.ts
    noUnqualifiedGoto.ts
    noUnusedWorkingStorage.ts
    paragraphTooLong.ts
    requireStopRun.ts
    sqlMissingSqlca.ts
    dynamicCallLiteral.ts
tests/
  lexer.test.ts
  preprocessor.test.ts
  parser.test.ts
  rules.test.ts
  linter.test.ts
```

## Development

```sh
npm install
npm run build
npm test
```

To run the CLI directly from the development tree without a global install:

```sh
npm exec cobolinti -- MYPGM.CBLLE
```

## Roadmap

- [ ] Full COPY member expansion (requires library list / path config)
- [ ] Embedded SQL host variable type checking
- [ ] LSP server mode
- [ ] VS Code extension wrapping the LSP server
- [x] `no-examine` rule — obsolete `EXAMINE` verb detection
- [x] `no-level-77` rule — level-77 item discouragement
- [x] `dynamic-call-literal` rule — dynamic vs. static `CALL` binding
- [x] Rule `options` support — per-rule configuration (e.g. `paragraph-too-long` threshold)
- [ ] `no-perform-thru` rule — flag `PERFORM para THRU para` range coupling
- [ ] `>>DEFINE` / conditional compilation handling

## License

Apache License 2.0 — see [LICENSE](./LICENSE).

## Contributing

Issues and pull requests welcome. The IBM i COBOL community is small but the
tooling gap is real — contributions from IBM i practitioners are especially
valuable.
