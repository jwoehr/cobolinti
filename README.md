# cobolinti

IBM i COBOL linter — static analysis and diagnostics for IBM i COBOL source
files.

Copyright 2026 Jack Woehr [jwoehr@softwoehr.com](mailto:jwoehr@softwoehr.com)

Licensed under the Apache License, Version 2.0 (the "License"); you may not use
the files of this project except in compliance with the License. You may obtain
a copy of the License at

[http://www.apache.org/licenses/LICENSE-2.0](http://www.apache.org/licenses/LICENSE-2.0)

Unless required by applicable law or agreed to in writing, software distributed
under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR
CONDITIONS OF ANY KIND, either express or implied. See the License for the
specific language governing permissions and limitations under the License.

## First, a word from the Human

Most of this document is AI generated (as you can easily tell) so here is my own
entirely human-generated section.

I started this project based on my professional interest in maintaining and
modernizing IBM i COBOL, supported by:

- the belief that generative AI agentic code assistance nowadays makes the
  output language a matter of mere convenience, and
- the understanding based on decades of software engineering that modernizing
  and modularizing an extant and proven code base is almost always more
  satisfactory and economical than rearchitecting and recoding.

In other words, why exit the COBOL platform, which is simple, solid,
predictable, and reliable when junior engineers, who come to the job already
familiar with agentic coding, can become productive on the platform within a
matter of weeks assisted by modern tools that make learning easy and alleviate
the tedium once associated with COBOL programming?

Most likely this `cobolinti` project will remain a tiny snowflake in the
blizzard of machine-assisted creativity unleashed upon our discipline by agentic
coding. If `cobolinti` continues, it will be because YOU are interested and

- you use `cobolinti` and popularize the project
- you interact with the project via the issue tracker
- you participate with pull requests

**Open Source for the Win!** Enjoy, and thank you!

## Overview

`cobolinti` is an open-source linter for IBM i COBOL (ILE COBOL, formerly
SAA/400 COBOL). It fills a tooling gap: unlike z/OS COBOL, IBM i COBOL has no
widely available static analysis tool, linter, or language-server diagnostic
provider.

The project is usable as:

- **A CLI tool** — lint `.cblle` / `.sqlcblle` / `.cbl` files in a CI/CD
  pipeline or from the terminal
- **A Node.js library** — integrate into VS Code extensions (e.g. Code for IBM
  i) or other tooling
- **A VS Code extension** — install the `.vsix` for inline diagnostics via the
  bundled LSP server
- **An LSP server** — `cobolinti-lsp` speaks stdio LSP and works with any
  LSP-compatible editor

## Features

| Rule                               | Severity | Description                                                                                                                 |
| ---------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| `no-alter`                         | warning  | Flags the obsolete `ALTER` statement                                                                                        |
| `no-examine`                       | warning  | Flags the obsolete `EXAMINE` verb (use `INSPECT` instead)                                                                   |
| `no-level-77`                      | info     | Flags level-77 data items; use level-01 elementary items instead                                                            |
| `no-unqualified-goto`              | warning  | Flags bare `GO TO` without `DEPENDING ON`                                                                                   |
| `no-unused-working-storage`        | info     | Reports unreferenced `WORKING-STORAGE` items                                                                                |
| `paragraph-too-long`               | info     | Reports paragraphs exceeding 50 statements (configurable via `options.max`)                                                 |
| `require-stop-run`                 | warning  | Checks that the procedure division contains at least one `STOP RUN` or `GOBACK`                                             |
| `sql-missing-sqlca`                | warning  | Checks that programs using `EXEC SQL` declare `SQLCA`                                                                       |
| `dynamic-call-literal`             | info     | Flags `CALL identifier` (dynamic binding); prefer `CALL 'LITERAL'` on IBM i                                                 |
| `no-perform-thru`                  | warning  | Flags `PERFORM para THRU para` range coupling; prefer explicit PERFORM by name                                              |
| `no-move-corresponding`            | info     | Flags `MOVE/ADD/SUBTRACT CORRESPONDING`; fragile implicit field matching                                                    |
| `require-program-id`               | warning  | Checks that an explicit `PROGRAM-ID` paragraph is present                                                                   |
| `no-next-sentence`                 | warning  | Flags the obsolete `NEXT SENTENCE` statement; use `CONTINUE`                                                                |
| `no-open-without-close`            | warning  | Checks that every `OPEN`ed file has a corresponding `CLOSE`                                                                 |
| `no-pic-without-usage`             | info     | Flags numeric `PIC 9…` items without an explicit `USAGE` clause (defaults to slow DISPLAY on IBM i)                         |
| `sql-select-star`                  | warning  | Flags `SELECT *` in embedded SQL; explicit column lists are safer and schema-change resilient                               |
| `sql-missing-whenever`             | info     | Checks that programs with executable SQL have `WHENEVER SQLERROR` and `WHENEVER NOT FOUND` directives                       |
| `no-redefines-on-01`               | info     | Flags level-01 `REDEFINES` clauses; top-level storage aliasing is a common source of bugs                                   |
| `no-occurs-without-indexed-by`     | info     | Flags `OCCURS` tables without `INDEXED BY`; INDEX access is faster than subscripting on IBM i                               |
| `require-author`                   | hint     | Encourages an `AUTHOR` paragraph in the `IDENTIFICATION DIVISION` for maintainability                                       |
| `no-global-data`                   | warning  | Flags `GLOBAL` data items; implicit shared state between nested programs is hard to reason about                            |
| `no-string-unstring`               | info     | Flags `STRING`/`UNSTRING` statements; reference modification or `INSPECT` is usually clearer                                |
| `no-compute-without-on-size-error` | warning  | Flags `COMPUTE`, `ADD`, `SUBTRACT`, `MULTIPLY` and `DIVIDE` without `ON SIZE ERROR`; numeric overflow is silently truncated |
| `no-abbreviated-conditions`        | warning  | Flags abbreviated relational conditions (e.g. `IF X = 1 OR 2`); write the full condition in each branch                     |
| `no-short-paragraph-name`          | info     | Flags paragraph names shorter than 3 characters (configurable via `options.min`); use descriptive names                     |
| `no-high-level-value-all`          | warning  | Flags `VALUE ALL` on multi-byte or group items; EBCDIC byte-fill is code-page dependent on IBM i                            |
| `no-goback-in-subprogram`          | warning  | Flags `STOP RUN` in subprograms (`PROCEDURE DIVISION USING`); use `GOBACK` or `EXIT PROGRAM` to return without ending the activation group |
| `no-fall-through-evaluate`         | warning  | Flags `EVALUATE` blocks without `WHEN OTHER`; unmatched values fall through silently                                        |
| `consistent-quote-style`           | warning  | When `PROCESS APOS` or `PROCESS QUOTE` is declared, flags string literals that use the wrong delimiter                      |
| `require-file-status`              | warning  | Flags a `SELECT` entry without a `FILE STATUS` clause                                                                       |
| `no-io-without-handler`            | warning  | Flags `READ`, `WRITE`, `REWRITE`, `DELETE` and `START` with no `AT END` / `INVALID KEY` phrase and no `FILE STATUS`         |
| `no-undefined-paragraph`           | error    | Flags `PERFORM` and `GO TO` targets that are not defined as a paragraph or section                                          |
| `no-unused-paragraph`              | info     | Flags paragraphs and sections that nothing performs, jumps to or falls through into                                         |
| `no-duplicate-paragraph-name`      | error    | Flags a paragraph or section name reused in the same scope                                                                  |
| `no-call-without-on-exception`     | warning  | Flags `CALL` without `ON EXCEPTION` or `ON OVERFLOW`                                                                        |
| `no-unreachable-code`              | warning  | Flags statements after `STOP RUN`, `GOBACK` or an unconditional `GO TO` in the same statement list                          |
| `no-text-past-column-72`           | warning  | Flags code that runs past column 72 in fixed-format source; the compiler ignores it                                         |
| `sql-update-delete-without-where`  | warning  | Flags embedded SQL `UPDATE` and `DELETE FROM` with no `WHERE` clause                                                        |
| `sql-undefined-host-variable`      | warning  | Flags `:HOSTVAR` names in embedded SQL that are not declared in the Data Division                                           |
| `no-string-without-on-overflow`    | warning  | Flags `STRING` and `UNSTRING` without `ON OVERFLOW`; truncation goes unreported                                             |
| `no-search-without-at-end`         | warning  | Flags `SEARCH` and `SEARCH ALL` without `AT END`; a failed search falls through silently                                    |
| `no-qcmdexc-dynamic`               | warning  | Flags `CALL 'QCMDEXC'` / `CALL 'SYSTEM'` whose command string is held in a variable                                         |
| `no-io-on-unopened-file`           | warning  | Flags `READ`, `WRITE`, `REWRITE`, `DELETE`, `START` and `CLOSE` on a file that no `OPEN` statement names                    |
| `require-scope-terminators`        | warning  | Flags `IF`, `EVALUATE` and statements with `AT END`, `ON SIZE ERROR` etc. that end without `END-IF`, `END-READ` and the like |
| `parse-issue`                      | info     | Reports source the parser could not understand; other rules may miss problems around it                                     |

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

### Default behaviour (no config file)

When no `--config` flag is supplied, cobolinti runs with an empty configuration:
**all 45 built-in rules are active at their default severities** (see the
Features table above). No `.cobolinti.json` file is required unless you need to
change a severity, disable a rule, set a default source format, or add copybook
paths.

### What a config file changes — and what it doesn't

A `.cobolinti.json` file _overrides_ specific settings; everything not mentioned
keeps its built-in default:

| Scenario                                                   | Result                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| No `.cobolinti.json` / no `--config` flag                  | All rules run at their built-in default severities                                                |
| Config file present, **`"rules"` key absent**              | Same as above — all rules run at their built-in default severities                                |
| Config file present, `"rules"` present, **a rule omitted** | That rule runs at its built-in default severity (omitting a rule is not the same as disabling it) |
| Config file present, rule listed with `"severity": "off"`  | That rule is disabled; no diagnostic is emitted for it                                            |
| Config file present, rule listed with a severity value     | That severity replaces the built-in default for that rule                                         |

In short: **the `"rules"` section is a selective override map, not an
allow-list.** Any rule you do not mention continues to run as if no config
existed.

---

Create a `.cobolinti.json` file in your project root. All fields are optional —
omit any that you do not need.

```json
{
  "defaultFormat": "Fixed",
  "copybookPaths": ["./copybooks", "./QCPYSRC"],
  "rules": {
    "no-alter": { "severity": "error" },
    "no-examine": { "severity": "warning" },
    "no-level-77": { "severity": "info" },
    "no-unqualified-goto": { "severity": "warning" },
    "no-unused-working-storage": { "severity": "warning" },
    "paragraph-too-long": { "severity": "warning", "options": { "max": 30 } },
    "require-stop-run": { "severity": "warning" },
    "sql-missing-sqlca": { "severity": "warning" },
    "dynamic-call-literal": { "severity": "off" },
    "no-perform-thru": { "severity": "warning" },
    "no-move-corresponding": { "severity": "info" },
    "require-program-id": { "severity": "warning" },
    "no-next-sentence": { "severity": "warning" },
    "no-open-without-close": { "severity": "warning" },
    "no-pic-without-usage": { "severity": "info" },
    "sql-select-star": { "severity": "warning" },
    "sql-missing-whenever": { "severity": "info" },
    "no-redefines-on-01": { "severity": "info" },
    "no-occurs-without-indexed-by": { "severity": "info" },
    "require-author": { "severity": "hint" },
    "no-global-data": { "severity": "warning" },
    "no-string-unstring": { "severity": "info" },
    "no-compute-without-on-size-error": { "severity": "warning" },
    "no-abbreviated-conditions": { "severity": "warning" },
    "no-short-paragraph-name": { "severity": "info", "options": { "min": 3 } },
    "no-high-level-value-all": { "severity": "warning" },
    "no-goback-in-subprogram": { "severity": "warning" },
    "no-fall-through-evaluate": { "severity": "warning" },
    "consistent-quote-style": { "severity": "warning" }
  }
}
```

### Top-level fields

| Field           | Type                  | Default                               | Description                                                                                                                                                     |
| --------------- | --------------------- | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `defaultFormat` | `"Fixed"` \| `"Free"` | `"Fixed"`                             | Source format assumed when `>>FREE` / `>>FIXED` directives are absent. Fixed format uses columns 1–6 (sequence), column 7 (indicator), and columns 8–72 (code). |
| `copybookPaths` | `string[]`            | `[]`                                  | Directories (or file paths) searched when resolving `COPY` directives. Relative paths are resolved from the working directory.                                  |
| `rules`         | `object`              | all rules at their default severities | Per-rule configuration map. Keys are rule IDs (e.g. `"no-alter"`); values are [`RuleConfig`](#ruleid-ruleconfig) objects.                                       |

### `"<ruleId>": RuleConfig`

Each entry under `"rules"` is an object with the following fields:

| Field      | Type                                                        | Required | Description                                                                               |
| ---------- | ----------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| `severity` | `"error"` \| `"warning"` \| `"info"` \| `"hint"` \| `"off"` | yes      | Overrides the rule's built-in default severity. Use `"off"` to disable the rule entirely. |
| `options`  | `object`                                                    | no       | Rule-specific tuning options (see table below).                                           |

### Rule `options`

| Rule                      | Option | Type     | Default | Description                                               |
| ------------------------- | ------ | -------- | ------- | --------------------------------------------------------- |
| `paragraph-too-long`      | `max`  | `number` | `50`    | Maximum number of statements per paragraph                |
| `no-short-paragraph-name` | `min`  | `number` | `3`     | Minimum number of characters required in a paragraph name |

All other rules have no configurable options.

### Severity values

| Value       | Meaning                                      |
| ----------- | -------------------------------------------- |
| `"error"`   | Exit code 1; shown as an error in editors    |
| `"warning"` | Exit code 0; shown as a warning              |
| `"info"`    | Exit code 0; shown as an information message |
| `"hint"`    | Exit code 0; shown as a hint                 |
| `"off"`     | Rule is disabled; no diagnostic is emitted   |

## Library API

```typescript
import { Linter, SourceFormat } from "cobolinti";

const linter = new Linter({
  defaultFormat: SourceFormat.Fixed,
  rules: {
    "no-alter": { severity: "error" },
  },
});

// Lint a string
const result = linter.lintSource(cobolSource, "MYPGM.CBLLE");
console.log(result.diagnostics);

// Lint a file on disk
const fileResult = await linter.lintFile("./src/MYPGM.CBLLE");
```

### Pipeline access

```typescript
import { tokenize, preprocess, parse } from "cobolinti";

// Individual pipeline stages
const { tokens, finalFormat, processOptions } = tokenize(source);
const pre = preprocess(tokens, processOptions, finalFormat);
const ast = parse(pre.tokens, pre.sourceFormat, pre.processOptions);
```

## IBM i Source Formats

cobolinti supports both IBM i COBOL source formats:

| Format              | Description                                           |
| ------------------- | ----------------------------------------------------- |
| **Fixed** (default) | Columns 1–6 sequence, col 7 indicator, cols 8–72 code |
| **Free**            | No column significance; full line available           |

Format switches (`>>FREE` / `>>FIXED`) within a source file are handled
automatically.

The IBM i `PROCESS` statement (compiler directives on the first line) is parsed
and its options are available in the AST.

> **Limitation — `PROCESS` only, not compile-command options:** cobolinti reads
> compiler options exclusively from the in-source `PROCESS` statement. Options
> supplied at compile time via `CRTBNDC OPTION(*APOS)`,
> `CRTSQLCBLI OPTION(*APOS)`, or similar commands are invisible to a static
> linter. Rules that depend on compiler options (such as
> `consistent-quote-style`) only fire when the relevant option is explicitly
> declared in the source file's `PROCESS` statement. If your shop sets quoting
> style via the compile command rather than `PROCESS`, add `PROCESS APOS` (or
> `PROCESS QUOTE`) to your source files to enable enforcement.

## Project structure

This is an npm workspaces monorepo. Each package lives under `packages/`.

```text
packages/
  cobolinti/                   Published npm package — CLI + Node.js library
    src/
      types.ts                 Core AST, token, and diagnostic types
      lexer.ts                 Tokenizer (fixed/free format, PROCESS, EXEC SQL)
      preprocessor.ts          COPY directive recording, comment/sequence stripping
      parser.ts                Facade: re-exports the recursive-descent parser
      parser/                  Recursive-descent COBOL parser → CompilationUnit AST
        cursor.ts              Token cursor (noise filtering, EXEC blocks, references)
        expressions.ts         Arithmetic expressions and conditions
        procedure.ts           Procedure Division: sentences and statements
        data.ts                Data Division: items, FD/SD
        environment.ts         Environment Division: SPECIAL-NAMES, FILE-CONTROL
        index.ts               Division dispatch and reference marking
      walker.ts                AST walker used by the rules (reaches nested statements)
      linter.ts                Orchestrator (lex → preprocess → parse → rules)
      cli.ts                   CLI entry point
      index.ts                 Public API exports
      rules/
        index.ts               Rule registry
        noAlter.ts
        noExamine.ts
        (... all rule modules)
    tests/
      lexer.test.ts
      preprocessor.test.ts
      parser.test.ts
      parser-structure.test.ts
      parser-compat.test.ts    Corpus diagnostics vs. baseline.json + allowlist.json
      rules.test.ts
      linter.test.ts
      corpus/                  Sample programs and recorded baseline
  cobolinti-lsp/               LSP stdio server
    src/
      server.ts                Language Server Protocol entry point
  vscode-cobolinti/            VS Code extension
    src/
      extension.ts             LanguageClient wrapper
    prepackage.mjs             Vendors cobolinti + LSP server into server/
    language-configuration.json
```

## Development

### Prerequisites

- Node.js 20 or later
- npm 10 or later (workspaces support)

### Initial setup

Clone the repository and install all workspace dependencies from the monorepo
root:

```sh
git clone https://github.com/jwoehr/cobolinti.git
cd cobolinti
npm install
```

### Building the entire project from scratch

[`build.sh`](build.sh) at the monorepo root performs every step in the correct
order — dependency install, compile all three packages, vendor the LSP server,
and produce the `.vsix`:

```sh
./build.sh
```

#### Switches

| Switch         | Effect                                                        |
| -------------- | ------------------------------------------------------------- |
| `--no-install` | Skip `npm ci` (use when `node_modules` is already up to date) |
| `--no-test`    | Skip the Jest test suite for `packages/cobolinti`             |

The switches can be combined:

```sh
./build.sh --no-install --no-test   # compile + package only
```

On success the script prints the path to the generated `.vsix` file.

---

### Building and testing the core linter (`packages/cobolinti`)

The core linter produces the CLI binary and the Node.js library. Its
[`tsconfig.build.json`](packages/cobolinti/tsconfig.build.json) overrides the
base `tsconfig.json` to enable emit (`noEmit: false`) and restrict compilation
to `src/` only (excluding tests).

```sh
cd packages/cobolinti
npm run build      # compiles src/ → dist/
npm test           # runs all Jest tests
npm run clean      # removes dist/
```

The compiled output lands in `packages/cobolinti/dist/`. The CLI entry point is
`dist/cli.js`; the library entry point is `dist/index.js`.

To run the CLI directly from the development tree without installing it
globally:

```sh
# from packages/cobolinti/
npm exec cobolinti -- MYPGM.CBLLE

# or from anywhere in the monorepo
node packages/cobolinti/dist/cli.js MYPGM.CBLLE
```

### Building the LSP server (`packages/cobolinti-lsp`)

The LSP server wraps the core linter in a stdio Language Server Protocol
process. It imports `cobolinti` as a workspace dependency (resolved via the
monorepo symlink at `node_modules/cobolinti`).

```sh
cd packages/cobolinti-lsp
npm run build      # compiles src/ → dist/
npm run clean      # removes dist/
```

The LSP server is not meant to be run directly; it is vendored into the VS Code
extension by `prepackage.mjs` (see below).

### Building the VS Code extension (`packages/vscode-cobolinti`)

The extension has two build steps:

1. **Compile the extension host code** — the TypeScript in `src/` that VS Code
   loads directly:

   ```sh
   cd packages/vscode-cobolinti
   npm run build      # compiles src/ → dist/
   ```

2. **Vendor the LSP server and its dependencies** — `prepackage.mjs` copies the
   compiled `cobolinti-lsp` server and all its runtime dependencies (including
   `cobolinti` itself) into `server/`, making the extension fully
   self-contained:

   ```sh
   node prepackage.mjs
   ```

   This step must be re-run every time `packages/cobolinti` or
   `packages/cobolinti-lsp` are rebuilt.

After both steps, the full rebuild pipeline from the monorepo root is:

```sh
(cd packages/cobolinti && npm run build) && \
(cd packages/cobolinti-lsp && npm run build) && \
(cd packages/vscode-cobolinti && node prepackage.mjs)
```

### Running the extension in development mode

Use VS Code's
[extension development host](https://code.visualstudio.com/api/get-started/your-first-extension):

```sh
code --extensionDevelopmentPath=/path/to/cobolinti/packages/vscode-cobolinti
```

The extension host loads `dist/extension.js`, which spawns `server/server.js` as
a child process. The server resolves the `cobolinti` package from
`server/node_modules/cobolinti/` — the copy placed there by `prepackage.mjs`.

After any change to the core linter or LSP server, run the full rebuild pipeline
above and then reload the VS Code window (**Developer: Reload Window** from the
Command Palette).

> **Note:** if you have a released version of the extension installed (e.g. from
> a `.vsix` or the VS Code marketplace), remove it before using
> `--extensionDevelopmentPath` to ensure only the development copy is active:
>
> ```sh
> rm -rf ~/.vscode/extensions/cobolinti.vscode-cobolinti-*
> ```

### Packaging the VS Code extension as a `.vsix`

```sh
cd packages/vscode-cobolinti
npm run package    # runs build + prepackage + vsce package
```

This produces `vscode-cobolinti-<version>.vsix` in `packages/vscode-cobolinti/`.

## Parser

The parser is a recursive-descent parser. It builds sentences and nested
statements (`IF`/`ELSE`, inline `PERFORM`, `EVALUATE` `WHEN` bodies and
conditional phrases such as `AT END` and `ON SIZE ERROR`), parses conditions
into a tree, and records constructs it cannot parse in `unit.parseIssues`. The
`parse-issue` rule reports them.

Rules visit statements through the walker in `src/walker.ts` (`walkUnit`,
`collectParagraphs`) instead of iterating `paragraph.statements`, so a construct
nested inside an `IF` is seen. The supported grammar is listed in
[COBOL-PARSER-CHECKLIST.md](COBOL-PARSER-CHECKLIST.md).

Two checks guard the parser:

- `tests/parser-compat.test.ts` lints `tests/corpus/` and compares the result
  with `tests/corpus/baseline.json`. Intended changes are recorded in
  `tests/corpus/allowlist.json`.
- `tools/cobc-compare.mjs` parses the corpus with the built `dist/` and, when
  GnuCOBOL's `cobc` is installed, compares its verdict with the parser's.
  Without `cobc` it reports the parser column only.

## Roadmap

- [ ] Full COPY member expansion (requires library list / path config)
- [ ] Embedded SQL host variable type checking
- [x] LSP server mode
- [x] VS Code extension wrapping the LSP server
- [x] `no-examine` rule — obsolete `EXAMINE` verb detection
- [x] `no-level-77` rule — level-77 item discouragement
- [x] `dynamic-call-literal` rule — dynamic vs. static `CALL` binding
- [x] Rule `options` support — per-rule configuration (e.g. `paragraph-too-long`
      threshold)
- [x] `no-perform-thru` rule — flag `PERFORM para THRU para` range coupling
- [x] `no-move-corresponding` rule — flag `MOVE/ADD/SUBTRACT CORRESPONDING`
- [x] `require-program-id` rule — explicit PROGRAM-ID required on IBM i
- [x] `no-next-sentence` rule — obsolete `NEXT SENTENCE` statement
- [x] `no-open-without-close` rule — unclosed file open data paths on IBM i
- [x] `no-pic-without-usage` rule — numeric PIC without USAGE defaults to slow
      DISPLAY
- [x] `sql-select-star` rule — flag `SELECT *` in embedded SQL
- [x] `sql-missing-whenever` rule — flag missing `WHENEVER SQLERROR` /
      `WHENEVER NOT FOUND`
- [x] `no-redefines-on-01` rule — flag level-01 REDEFINES aliasing
- [x] `no-occurs-without-indexed-by` rule — flag OCCURS tables lacking INDEXED
      BY
- [x] `require-author` rule — encourage AUTHOR paragraph in IDENTIFICATION
      DIVISION
- [x] `no-global-data` rule — flag GLOBAL data items (implicit shared state)
- [x] `no-string-unstring` rule — flag STRING/UNSTRING; prefer reference
      modification
- [x] `no-compute-without-on-size-error` rule — flag COMPUTE without overflow
      handling
- [x] `no-abbreviated-conditions` rule — flag abbreviated relational conditions
      in IF
- [x] `no-short-paragraph-name` rule — flag uninformatively short paragraph
      names
- [x] `no-high-level-value-all` rule — flag VALUE ALL on multi-byte/group items
- [x] `no-goback-in-subprogram` rule — flag STOP RUN in subprograms (use GOBACK)
- [x] `no-fall-through-evaluate` rule — flag EVALUATE without WHEN OTHER
- [x] `consistent-quote-style` rule — flag string literals that contradict a
      declared `PROCESS APOS` / `PROCESS QUOTE` option
- [x] `require-file-status` rule — flag `SELECT` without `FILE STATUS`
- [x] `no-io-without-handler` rule — flag file I/O with no `AT END` /
      `INVALID KEY` and no `FILE STATUS`
- [x] `no-undefined-paragraph` rule — flag `PERFORM` / `GO TO` of an undefined
      name
- [x] `no-unused-paragraph` rule — flag paragraphs that nothing reaches
- [x] `no-duplicate-paragraph-name` rule — flag a name reused in the same scope
- [x] `no-call-without-on-exception` rule — flag `CALL` without `ON EXCEPTION`
- [x] `no-unreachable-code` rule — flag statements after `STOP RUN`, `GOBACK` or
      `GO TO`
- [x] `no-text-past-column-72` rule — flag code ignored past column 72
- [x] `sql-update-delete-without-where` rule — flag `UPDATE` / `DELETE FROM`
      without `WHERE`
- [x] `sql-undefined-host-variable` rule — flag undeclared SQL host variables
- [x] `no-string-without-on-overflow` rule — flag `STRING` / `UNSTRING` without
      `ON OVERFLOW`
- [x] `no-search-without-at-end` rule — flag `SEARCH` without `AT END`
- [x] `no-qcmdexc-dynamic` rule — flag run-time built `QCMDEXC` / `SYSTEM`
      commands
- [x] `no-io-on-unopened-file` rule — flag file I/O on a file never `OPEN`ed
- [x] `require-scope-terminators` rule — flag `IF`, `EVALUATE` and conditional
      phrases not closed by an `END-` terminator
- [x] `parse-issue` rule — report parser recovery points
- [ ] `>>DEFINE` / conditional compilation handling

## License

Apache License 2.0 — see [LICENSE](./LICENSE).

## Contributing

Issues and pull requests welcome. The IBM i COBOL community is small but the
tooling gap is real — contributions from IBM i practitioners are especially
valuable.
