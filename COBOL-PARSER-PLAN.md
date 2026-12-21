# Plan: a recursive-descent COBOL parser in TypeScript

This plan replaces the heuristic parser with a recursive-descent parser. The
ANTLR grammar `Cobol85.g4` and the IBM i ILE COBOL language reference serve as
references only. The plan generates no code from them and adds no ANTLR runtime.
See [COBOL-85.md](COBOL-85.md) for the background notes.

## Goals and non-goals

### Goals

- Replace the skip-to-full-stop heuristics in
  [parser.ts](packages/cobolinti/src/parser.ts) with a real statement and
  expression parser.
- Keep the lexer, the preprocessor and the lint-rule contract stable.
- Recover from errors well enough to give a useful tree and diagnostics on
  half-edited files in the LSP server.
- Keep [types.ts](packages/cobolinti/src/types.ts) as the contract between the
  parser and the rules, and extend it additively.

### Non-goals for the first pass

- Full semantic checking, such as type compatibility or undeclared names. The
  GnuCOBOL oracle covers that.
- COPY and REPLACE expansion. It stays on the README roadmap as a separate
  track.

## Starting point

- `parseStatement` handles about ten verbs specially. Everything else becomes a
  `GenericStatement` that is consumed up to the next full stop.
- `ParagraphNode.statements` in [types.ts](packages/cobolinti/src/types.ts) is
  flat, so nested statements are invisible to rules.
- Paragraph detection relies on the `STATEMENT_VERBS` heuristic: an identifier
  followed by a full stop that is not a verb.
- The Environment Division is skipped.
- 18 rule files in [rules](packages/cobolinti/src/rules) read statements,
  `conditionText`, `hasOnSizeError` or `hasCorresponding`.
- The `referenced` flag on data items is computed during parsing.
- Tests live in [parser.test.ts](packages/cobolinti/tests/parser.test.ts),
  [rules.test.ts](packages/cobolinti/tests/rules.test.ts) and
  [linter.test.ts](packages/cobolinti/tests/linter.test.ts).

## Phase overview

The following diagram shows the phase dependencies. Phases 3 and 4 can run in
parallel after Phase 2.

```mermaid
flowchart TD
    P0[Phase 0: Safety net] --> P1[Phase 1: Reference extraction]
    P1 --> P2[Phase 2: Parser foundation and AST extension]
    P2 --> P3[Phase 3: Procedure Division statements]
    P2 --> P4[Phase 4: Environment and Data Division]
    P3 --> P5[Phase 5: Expressions and conditions]
    P5 --> P6[Phase 6: Migrate rules to walker]
    P4 --> P6
    P6 --> P7[Phase 7: Differential validation]
    P7 --> P8[Phase 8: Cutover and cleanup]
```

## Phase 0: Safety net

1. Record the current behavior as a baseline:
   - Build a corpus directory with your existing test sources plus a few real
     fixed-format, free-format and `EXEC SQL` programs.
   - Snapshot the diagnostics from the current pipeline per file.
2. Add a `parser-compat` test that parses the corpus and asserts that the
   baseline diagnostics are unchanged, apart from an explicit allow-list of
   intended improvements.
3. Build the `cobc -fsyntax-only` harness described in
   [COBOL-85.md](COBOL-85.md) as a script outside the package, for example under
   `tools/`. At this stage it only reports and does not gate.

Exit criterion: the baseline runs in CI and passes against the current parser.

## Phase 1: Reference extraction

1. Go through `Cobol85.g4` and the IBM i ILE COBOL reference. Produce a
   checklist with one row per verb or clause. Record the syntax summary, the
   scope terminator, the conditional phrases and the IBM i differences.
2. Mark each row as one of these:
   - **Structured:** parsed into typed nodes.
   - **Opaque:** consumed correctly, but emitted as a `GenericStatement` with
     the verb and operand identifiers.
3. Decide which AST fields each current rule needs. Check the 18 rule files and
   list the fields they read.

Exit criterion: a checked-in checklist document. Keep it in the repository so
the grammar link in the notes is not the only record.

## Phase 2: Parser foundation and AST extension

1. **Split the parser** into a directory, for example `parser/` with
   `cursor.ts`, `procedure.ts`, `data.ts`, `environment.ts` and
   `expressions.ts`. Keep `parse()` exported from the same module path so the
   call in [linter.ts](packages/cobolinti/src/linter.ts) does not change.
2. **Cursor with checkpoints.** Add `mark()`, `reset()`, `expect()` and
   `accept()` helpers. Add a `matchWord` helper that treats keywords and
   identifiers consistently.
3. **Error recovery rules.** Decide these now and do not retrofit them:
   - Statement-level synchronization happens at a statement verb, a scope
     terminator such as `END-IF`, or a full stop.
   - Section and paragraph-level synchronization happens at a header.
   - A parse failure produces a `GenericStatement` with `verb` set and the node
     range extended to the sync point. It never throws out of `parse()`.
4. **Additive AST extension** in [types.ts](packages/cobolinti/src/types.ts).
   Existing fields and node types stay as they are:
   - Add `body?: AstNode[]` or equivalent children to nodes that nest, such as
     `IfStatement` with `thenBranch` and `elseBranch`.
   - Give `PerformStatementNode` an inline `body` and structured `until` and
     `varying` data.
   - Add a `Sentence` node. `NodeType.Sentence` already exists but is unused.
5. **A shared walker**, such as `walkStatements(node, visitor)`, exported from
   the package. It visits nested statements depth-first. Rules use it instead of
   their own `walkParagraphs` and `walkSections` loops.
6. **Reference tracking.** Make `referencedNames` part of the parser state and
   collect it from parsed operands instead of ad-hoc `Identifier` checks.

Exit criterion: the baseline still passes with the foundation in place. The new
fields exist but are unpopulated.

## Phase 3: Procedure Division statements

Implement in dependency order. After each group, run the baseline and add
targeted tests.

1. **Sentences and scope.** A sentence is a list of statements ended by a full
   stop. A full stop terminates every open implicit scope.
2. **Control flow:**
   - `IF`, `ELSE` and `END-IF`
   - `EVALUATE`, `WHEN` and `END-EVALUATE`
   - `PERFORM` in all its forms: out-of-line, inline, `TIMES`, `UNTIL` and
     `VARYING`
   - `GO TO` with and without `DEPENDING`
   - `NEXT SENTENCE`, `CONTINUE`, `EXIT` variants, `STOP`, `GOBACK` and `ALTER`
3. **Data movement and arithmetic:** `MOVE`, `INITIALIZE`, `SET`, `ADD`,
   `SUBTRACT`, `MULTIPLY`, `DIVIDE` and `COMPUTE`. Cover `ON SIZE ERROR`,
   `NOT ON SIZE ERROR` and `CORRESPONDING`.
4. **Strings and tables:** `STRING`, `UNSTRING`, `INSPECT`, `EXAMINE`, `SEARCH`
   and `SEARCH ALL`.
5. **I/O:** `OPEN`, `CLOSE`, `READ`, `WRITE`, `REWRITE`, `DELETE`, `START`,
   `ACCEPT` and `DISPLAY`. Cover `AT END`, `INVALID KEY` and their `NOT` forms.
6. **Calls:** `CALL ... USING ... ON EXCEPTION` and `CANCEL`.
7. **Embedded SQL:** keep the existing `ExecSql` token handling.
8. **Unrecognized or dialect verbs** fall back to the opaque `GenericStatement`
   path with the shared sync rules.

The paragraph-header heuristic gets replaced. A paragraph name can only appear
where a sentence could start. With real sentence boundaries, the
`STATEMENT_VERBS` exclusion list is no longer needed for most cases.

Exit criterion: every statement in the Phase 1 checklist is structured or
explicitly opaque. The baseline is unchanged or differs only where intended.

## Phase 4: Environment and Data Division

1. **Environment Division:** parse `CONFIGURATION SECTION` (`SPECIAL-NAMES`,
   including `DECIMAL-POINT IS COMMA`) and `INPUT-OUTPUT SECTION`
   (`FILE-CONTROL`). Populate the existing `environmentDivision?: AstNode` slot.
2. **Feedback to the lexer.** `DECIMAL-POINT IS COMMA` changes how numeric
   literals are tokenized. Decide whether the lexer does a pre-scan, as the
   notes suggest, or whether the parser re-lexes. A pre-scan is simpler.
3. **Data Division:** keep what `parseDataItem` does today, and make it complete
   for these:
   - `FD` and `SD`
   - level 66 and level 88 entries
   - `OCCURS ... DEPENDING ON`
   - `VALUE` forms
   - `SYNCHRONIZED`, `JUSTIFIED` and `BLANK WHEN ZERO`
   - `COPY` inside data entries

Exit criterion: no `skipUntil` remains at division level.

## Phase 5: Expressions and conditions

1. Add an arithmetic expression parser with precedence for unary operators,
   `**`, `*` and `/`, and `+` and `-`.
2. Add a condition parser covering relational, class, sign, condition-name and
   compound conditions, including abbreviated forms.
3. Replace the `conditionText` string with structured conditions. Keep
   `conditionText` populated for compatibility until Phase 6 finishes, then
   remove it.
4. Add reference modification and subscript parsing, and qualified names such as
   `A OF B`.

Abbreviated-condition detection, such as `IF A = B OR C`, is the clearest gain
here. The current rule has to reverse-engineer it from text.

## Phase 6: Migrate rules to the walker

1. Convert rules one at a time to use the shared walker so that nested
   statements are covered. Today a rule like
   [noAlter.ts](packages/cobolinti/src/rules/noAlter.ts) misses an `ALTER`
   nested in an `IF` body.
2. For each rule, add a test with the construct nested in `IF` and `PERFORM` to
   lock in the improvement.
3. Remove the compatibility fields (`conditionText`, `hasOnSizeError`) only
   after no rule reads them.

Exit criterion: no rule iterates `paragraph.statements` by hand.

## Phase 7: Differential validation

1. Run the harness over the corpus and bucket the results as the notes describe:
   - both pass
   - parser fails but `cobc` passes (grammar gap)
   - parser passes but `cobc` fails
   - both fail
2. Add a strict parse-error channel. The LSP server should not show parse errors
   yet, but the harness needs a count of statements that fell back to recovery.
3. Triage the buckets by root cause: grammar gap, preprocessor drift, dialect
   difference or a `cobc` semantic check.
4. Check performance on the largest corpus file against the old parser, in a
   cold LSP process.

NIST CCVS85 is fixed-format only, so you need an extra corpus for free-format
source and `EXEC SQL`.

## Phase 8: Cutover and cleanup

1. Delete the old heuristics, the `STATEMENT_VERBS` set and the dead
   `skipToFullStop` paths.
2. Update [README.md](README.md): the roadmap and the description of the
   heuristic parser.
3. Keep the differential harness as a CI job. Make it informational at first,
   then gating once the failure buckets are understood.

## Risks and decisions

| Risk or decision                                                       | Mitigation                                                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| A full stop closes all open scopes, while `END-IF` does not need one   | Model sentences explicitly in Phase 2 and test with nested and unterminated cases    |
| Many words are keywords in one context and valid data names in another | The parser decides by context, and the lexer `KEYWORDS` set stays advisory           |
| LSP responsiveness on large or half-typed files                        | Parse never throws, recovery is bounded, and Phase 7 measures timing                 |
| IBM i dialect gaps in `Cobol85.g4`                                     | Treat the ILE COBOL reference as the authority and record the differences in Phase 1 |
| Rules depend on heuristic quirks                                       | The baseline test makes each behavior change explicit                                |
| Scope creep into semantics                                             | Anything that needs symbol resolution is a separate pass that reads the AST          |

## Suggested first slice

For a quick, reviewable first milestone, do these steps in order:

1. Complete Phase 0.
2. Complete Phase 2.
3. Implement `IF`, `ELSE`, `END-IF` and inline `PERFORM` from Phase 3.
4. Migrate only the `no-alter` rule to the walker.

This proves the whole path end to end on one small rule before you commit to the
rest.
