# Notes on implementing a more complete COBOL-85 grammar

- ANTLR4 [antlr/grammars-v4](https://github.com/antlr/grammars-v4/tree/master/cobol85): Provides Cobol85.g4 paired with Cobol85Preprocessor.g4.
- Expect to pair it with preprocessor/normalization code for margins, continuations, COPY/REPLACE, and embedded SQL.
- Lexical front-end required: Fixed 80-column margins, indicator-column continuations, and DECIMAL-POINT IS COMMA or PROCESS APOS usually need a pre-pass before grammar rules can parse cleanly.

To run a differential check between your COBOL-85 parser and **GnuCOBOL** on **NIST CCVS85**, use `cobc -fsyntax-only` (with a COBOL-85 dialect flag such as `-std=cobol85`) as a syntax/semantic oracle, normalize both sides into a common program/diagnostic record, and classify disagreements by root cause rather than raw pass/fail counts.

## Using GnuCOBOL as a Syntax Oracle

### 1. Run GnuCOBOL as a Syntax Oracle

Invoke `cobc` with the same copybook paths and fixed-format assumptions your parser uses, keeping the compiler in syntax-only mode so link/runtime issues do not pollute the comparison:

```bash
cobc -fsyntax-only -std=cobol85 -Wall -I ./copybooks -o /dev/null NC101A.cob 2> NC101A.cobc.err

```

Key flags to keep consistent across runs:

- **Standard & warnings:** `-std=cobol85 -fsyntax-only` establishes the baseline; add `-Wno-dialect` or module toggles only if you explicitly track vendor extensions separately.
- **Include paths:** Pass `-I` for copybooks and match how `COPY` / `REPLACE` is resolved in your parser.
- **Exit code + stderr:** Exit `0` with no errors indicates `cobc` accepted the syntax/semantic check; non-zero means syntax or semantic rejection.

### 2. Normalize Both Sides to a Comparison Record

Map each program's parser run and GnuCOBOL run into one comparable record:

| Field | Your Parser | GnuCOBOL (`cobc`) |
| --- | --- | --- |
| `program_id` | Filename / CCVS85 ID | Same |
| `status` | `pass` / `error` / `timeout` | `pass` (rc=0) / `error` (rc!=0) |
| `diagnostics` | Normalized `(line, col, code, msg)` | Parsed `(line, severity, msg)` from `stderr` |
| `copy_expanded` | Whether `COPY` succeeded | Whether `-I` resolution succeeded |

### 3. Triage the Four Differential Buckets

1. **Both pass:** Baseline agreement (still spot-check AST shape on a sample).
2. **Parser fails, `cobc` passes (false negative):** Likely a grammar gap, missing lexer mode (for example `DECIMAL-POINT IS COMMA`), or incomplete `REPLACE` handling.
3. **Parser passes, `cobc` fails (false positive):** Either a permissive grammar rule or a **semantic/type check** `cobc` enforces that a pure syntax parser does not (for example, undeclared data names, invalid `USAGE`/picture combinations, or `SEARCH ALL` key mismatches).
4. **Both fail:** Check whether line numbers and failure categories align; mismatches here often point to preprocessor/margin-slicing divergence.

### 4. Practical Guardrails

- **Isolate preprocessor drift first:** Before blaming grammar rules, verify both tools saw the exact same expanded source (or run both after a shared margin/copybook pass) so `COPY` path differences do not look like parser bugs.
- **Watch dialect flags:** CCVS85 exercises optional and obsolete COBOL-85 constructs; separate "grammar cannot parse" from "rejected under strict standard mode" in your CI report.
