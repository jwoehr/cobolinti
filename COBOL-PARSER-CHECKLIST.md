# COBOL parser reference checklist

This checklist is the Phase 1 deliverable of
[COBOL-PARSER-PLAN.md](COBOL-PARSER-PLAN.md). It records, per verb and clause,
what the recursive-descent parser in
[parser/](packages/cobolinti/src/parser/index.ts) accepts. The sources are the
ANTLR grammar `Cobol85.g4` and the IBM i ILE COBOL language reference. Neither
source generates code.

## Status values

- **Typed:** the parser emits a dedicated node type with typed fields.
- **Structured:** the parser emits a `GenericStatement` with the `verb`, the
  referenced operand names in `operands`, and nested imperative statements in
  `handlers`.
- **Opaque:** the parser consumes the statement up to the next statement
  boundary and emits a `GenericStatement` with `verb` set. It does not look
  inside the statement and records no parse issue. A verb that is not in the
  parser's verb tables is different: the parser emits a `GenericStatement` with
  `recovered` set and records a parse issue.

## Scope terminators

A full stop closes every open scope. An explicit terminator closes only its own
statement. The parser treats any word that starts with `END-` as a terminator
that ends the current statement list.

## Procedure Division statements

| Verb                     | Syntax summary                                           | Terminator     | Conditional phrases                     | IBM i notes                                                         | Status     |
| ------------------------ | -------------------------------------------------------- | -------------- | --------------------------------------- | ------------------------------------------------------------------- | ---------- |
| `IF`                     | `IF cond [THEN] stmts [ELSE stmts]`                      | `END-IF`       | `NEXT SENTENCE` in either branch        | -                                                                   | Typed      |
| `EVALUATE`               | `EVALUATE subj [ALSO subj] WHEN objs stmts ... OTHER`    | `END-EVALUATE` | -                                       | -                                                                   | Typed      |
| `PERFORM`                | out-of-line, inline, `TIMES`, `UNTIL`, `VARYING`/`AFTER` | `END-PERFORM`  | `WITH TEST BEFORE/AFTER`                | -                                                                   | Typed      |
| `GO TO`                  | `GO [TO] p [p ...] [DEPENDING [ON] id]`                  | -              | -                                       | -                                                                   | Typed      |
| `ALTER`                  | `ALTER p TO [PROCEED TO] p ...`                          | -              | -                                       | Obsolete                                                            | Typed      |
| `STOP`                   | `STOP RUN` or `STOP literal`                             | -              | -                                       | -                                                                   | Typed      |
| `GOBACK`                 | `GOBACK`                                                 | -              | -                                       | -                                                                   | Typed      |
| `EXIT`                   | `EXIT [PROGRAM / PARAGRAPH / SECTION / PERFORM [CYCLE]]` | -              | -                                       | -                                                                   | Structured |
| `CONTINUE`               | `CONTINUE`                                               | -              | -                                       | -                                                                   | Structured |
| `NEXT SENTENCE`          | `NEXT SENTENCE`                                          | -              | -                                       | Obsolete                                                            | Structured |
| `MOVE`                   | `MOVE [CORR] src TO tgt ...`                             | -              | -                                       | -                                                                   | Structured |
| `INITIALIZE`             | `INITIALIZE ids [REPLACING cat DATA BY v]`               | -              | -                                       | -                                                                   | Structured |
| `SET`                    | `SET ids TO v / UP BY / DOWN BY / TO TRUE`               | -              | -                                       | `SET ... TO ADDRESS OF` accepted                                    | Structured |
| `ADD`                    | `ADD ops TO ids [ROUNDED]`, `ADD ... GIVING`, `CORR`     | `END-ADD`      | `ON SIZE ERROR`, `NOT ON SIZE ERROR`    | -                                                                   | Structured |
| `SUBTRACT`               | `SUBTRACT ops FROM ids`, `GIVING`, `CORR`                | `END-SUBTRACT` | `ON SIZE ERROR`, `NOT ON SIZE ERROR`    | -                                                                   | Structured |
| `MULTIPLY`               | `MULTIPLY a BY b [GIVING c]`                             | `END-MULTIPLY` | `ON SIZE ERROR`, `NOT ON SIZE ERROR`    | -                                                                   | Structured |
| `DIVIDE`                 | `DIVIDE a INTO/BY b [GIVING c] [REMAINDER r]`            | `END-DIVIDE`   | `ON SIZE ERROR`, `NOT ON SIZE ERROR`    | -                                                                   | Structured |
| `COMPUTE`                | `COMPUTE ids [ROUNDED] = expr`                           | `END-COMPUTE`  | `ON SIZE ERROR`, `NOT ON SIZE ERROR`    | -                                                                   | Structured |
| `STRING`                 | `STRING srcs DELIMITED BY d ... INTO tgt [POINTER p]`    | `END-STRING`   | `ON OVERFLOW`, `NOT ON OVERFLOW`        | -                                                                   | Structured |
| `UNSTRING`               | `UNSTRING src [DELIMITED BY d] INTO tgts [TALLYING]`     | `END-UNSTRING` | `ON OVERFLOW`, `NOT ON OVERFLOW`        | -                                                                   | Structured |
| `INSPECT`                | `INSPECT id TALLYING / REPLACING / CONVERTING`           | -              | -                                       | -                                                                   | Structured |
| `EXAMINE`                | `EXAMINE id TALLYING / REPLACING`                        | -              | -                                       | Obsolete                                                            | Typed      |
| `SEARCH`                 | `SEARCH [ALL] tbl [VARYING i] AT END ... WHEN ...`       | `END-SEARCH`   | `AT END`                                | -                                                                   | Structured |
| `OPEN`                   | `OPEN INPUT/OUTPUT/I-O/EXTEND files ...`                 | -              | -                                       | -                                                                   | Typed      |
| `CLOSE`                  | `CLOSE files [WITH LOCK / NO REWIND]`                    | -              | -                                       | -                                                                   | Typed      |
| `READ`                   | `READ f [NEXT/PREVIOUS] [INTO id] [KEY IS k]`            | `END-READ`     | `AT END`, `NOT AT END`, `INVALID KEY`   | -                                                                   | Structured |
| `WRITE`                  | `WRITE rec [FROM id] [BEFORE/AFTER ADVANCING n]`         | `END-WRITE`    | `INVALID KEY`, `AT END-OF-PAGE`         | -                                                                   | Structured |
| `REWRITE`                | `REWRITE rec [FROM id]`                                  | `END-REWRITE`  | `INVALID KEY`, `NOT INVALID KEY`        | -                                                                   | Structured |
| `DELETE`                 | `DELETE f [RECORD]`                                      | `END-DELETE`   | `INVALID KEY`, `NOT INVALID KEY`        | -                                                                   | Structured |
| `START`                  | `START f KEY IS rel k`                                   | `END-START`    | `INVALID KEY`, `NOT INVALID KEY`        | -                                                                   | Structured |
| `ACCEPT`                 | `ACCEPT id [FROM src]`                                   | `END-ACCEPT`   | `ON EXCEPTION`                          | -                                                                   | Structured |
| `DISPLAY`                | `DISPLAY ops [UPON dev] [WITH NO ADVANCING]`             | `END-DISPLAY`  | `ON EXCEPTION`                          | -                                                                   | Structured |
| `CALL`                   | `CALL tgt [USING [BY ...] args] [RETURNING id]`          | `END-CALL`     | `ON EXCEPTION`, `ON OVERFLOW` and `NOT` | Static or dynamic by operand kind                                   | Typed      |
| `CANCEL`                 | `CANCEL prog ...`                                        | -              | -                                       | -                                                                   | Structured |
| `EXEC SQL` / `EXEC CICS` | one `ExecSql` or `ExecCics` token per source line        | `END-EXEC`     | -                                       | Multi-line bodies are joined; `:host` variables count as references | Typed      |
| `JSON` / `XML`           | `JSON PARSE / GENERATE ... INTO ...`                     | `END-JSON`     | `ON EXCEPTION`, `NOT ON EXCEPTION`      | IBM i extension                                                     | Structured |
| `COMMIT` / `ROLLBACK`    | `COMMIT`, `ROLLBACK`                                     | -              | -                                       | -                                                                   | Structured |
| `SORT` / `MERGE`         | consumed to the next statement boundary                  | -              | -                                       | -                                                                   | Opaque     |
| `RELEASE` / `RETURN`     | `RELEASE rec [FROM id]`, `RETURN f AT END ...`           | `END-RETURN`   | `AT END`, `NOT AT END`                  | -                                                                   | Structured |
| `INVOKE`, `USE`, others  | dialect or rare verbs                                    | -              | -                                       | -                                                                   | Opaque     |

## Conditions and expressions

| Construct              | Status     | Notes                                                                |
| ---------------------- | ---------- | -------------------------------------------------------------------- |
| Arithmetic expressions | Typed      | Precedence: unary, `**`, `*` and `/`, `+` and `-`                    |
| Relational conditions  | Typed      | Symbol and word operators, `NOT` forms                               |
| Class conditions       | Typed      | `NUMERIC`, `ALPHABETIC`, `ALPHABETIC-LOWER`, `ALPHABETIC-UPPER`      |
| Sign conditions        | Typed      | `POSITIVE`, `NEGATIVE`, `ZERO`                                       |
| Condition names (88)   | Typed      | A bare identifier in a condition position                            |
| Compound conditions    | Typed      | `AND`, `OR`, `NOT`, parentheses                                      |
| Abbreviated conditions | Typed      | `abbreviated` flag on the relation that inherits subject or operator |
| Qualified names        | Typed      | `A OF B`, `A IN B`                                                   |
| Subscripts             | Typed      | `A (I J)`, `A (I + 1)`                                               |
| Reference modification | Typed      | `A (start : length)`                                                 |
| Function calls         | Structured | `FUNCTION name (args)` operands are tracked as references            |

## Environment and Data Division

| Construct                                               | Status     | Notes                                                                           |
| ------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------- |
| `CONFIGURATION SECTION`, `SPECIAL-NAMES`                | Typed      | `DECIMAL-POINT IS COMMA` is detected by a lexer pre-scan                        |
| `INPUT-OUTPUT SECTION`, `FILE-CONTROL`                  | Typed      | `SELECT` entries record file name and assigned device                           |
| `FD`, `SD`                                              | Typed      | Stored in `DataDivision.fileDescriptions`; the 01 records stay in `fileSection` |
| Level 66 (`RENAMES`), level 77, level 88                | Typed      | Level 88 records the `valueClause`                                              |
| `OCCURS ... DEPENDING ON`, `INDEXED BY`                 | Typed      | Sets `hasOccurs`, `hasIndexedBy`, `dependingOn`                                 |
| `VALUE`, `SYNCHRONIZED`, `JUSTIFIED`, `BLANK WHEN ZERO` | Typed      | Flags on the data item                                                          |
| `COPY` inside data entries                              | Structured | The lexer emits one `CopyStatement` token; the parser skips it                  |

## AST fields read by the rules

| Rule                                            | Fields read                                                                                                                 |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `no-alter`                                      | `AlterStatement` nodes                                                                                                      |
| `no-examine`                                    | `ExamineStatement` nodes                                                                                                    |
| `no-next-sentence`                              | `GenericStatement` with `verb` `NEXT`                                                                                       |
| `no-string-unstring`                            | `GenericStatement` with `verb` `STRING` or `UNSTRING`                                                                       |
| `no-move-corresponding`                         | `GenericStatement.hasCorresponding`, `verb`                                                                                 |
| `no-compute-without-on-size-error`              | `GenericStatement.verb`, `handlers`                                                                                         |
| `require-file-status`                           | `FileControlEntry.fileStatus`                                                                                               |
| `no-io-without-handler`                         | `GenericStatement.verb`, `operands`, `handlers`; `FileControlEntry.fileStatus`; FD and `fileSection` order                  |
| `no-undefined-paragraph`, `no-unused-paragraph` | `PerformStatement.target`, `thruTarget`; `GoToStatement.targets`; paragraph and section names; `operands`                   |
| `no-duplicate-paragraph-name`                   | `Paragraph.name`, `Section.name`                                                                                            |
| `no-call-without-on-exception`                  | `CallStatement.handlers`                                                                                                    |
| `no-unreachable-code`                           | `StopRunStatement`, `GobackStatement`, `GoToStatement`; nested statement lists                                              |
| `parse-issue`                                   | `CompilationUnit.parseIssues`                                                                                               |
| `no-abbreviated-conditions`                     | `IfStatement.condition`                                                                                                     |
| `no-fall-through-evaluate`                      | `EvaluateStatement.hasWhenOther`                                                                                            |
| `no-unqualified-goto`                           | `GoToStatement.targets`, `hasDepending`                                                                                     |
| `no-perform-thru`                               | `PerformStatement.hasThru`                                                                                                  |
| `dynamic-call-literal`                          | `CallStatement.isStatic`, `target`                                                                                          |
| `no-goback-in-subprogram`                       | `StopRunStatement`, `ProcedureDivision.hasUsingPhrase`                                                                      |
| `require-stop-run`                              | `StopRunStatement`, `GobackStatement`                                                                                       |
| `no-open-without-close`                         | `OpenStatement.fileNames`, `CloseStatement.fileNames`                                                                       |
| `paragraph-too-long`                            | `Paragraph.statements` length                                                                                               |
| `sql-select-star`, `sql-missing-*`              | `ExecSqlStatement.body`                                                                                                     |
| `no-unused-working-storage`                     | `DataItem.referenced`                                                                                                       |
| Data division rules                             | `DataItem` fields: `level`, `picClause`, `usageClause`, `valueClause`, `redefines`, `hasOccurs`, `hasIndexedBy`, `isGlobal` |

## IBM i differences recorded

- IBM i `PROCESS` statements and `>>FREE` toggles reach the parser as dropped
  tokens. The lexer owns them.
- `EXEC SQL` blocks arrive one line per token. The parser joins continuation
  lines up to `END-EXEC`.
- `JSON PARSE` and `JSON GENERATE` are IBM i extensions that are not in
  `Cobol85.g4`. The ILE COBOL reference is the authority.
- A paragraph name may start with a digit, such as `1000-INIT`. The lexer emits
  these as identifiers.
