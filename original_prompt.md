# What sort of tools for maintaining IBM i COBOL are absent from the platform and from vendor offerings?

---

**Status:** active  **Date:** 2026-12-17

---

### 👤 User

What sort of tools for maintaining IBM i COBOL are absent from the platform and from vendor offerings?

---

### 🤖 Assistant

> 🔧 called: list_ibm_doc_libraries

> 🔧 **list_ibm_doc_libraries** — done

### 🤖 Assistant

> 🔧 called: search_ibm_docs

The available IBM doc libraries don't include a dedicated IBM i library, but let me search for COBOL tooling on IBM i using the watsonx Code Assistant library, as IBM has specific modernization tooling for COBOL, and also check for any relevant IBM i coverage.

> 🔧 **search_ibm_docs** — docs_ibm_watsonx_code_assistant

### 🤖 Assistant

The IBM docs search confirms that IBM's COBOL tooling focus is primarily on **z/OS COBOL** (mainframe), not IBM i COBOL. This is an important distinction. Let me draw on broad knowledge of the IBM i ecosystem to give you a thorough, grounded answer, since there is no dedicated IBM i documentation library available here.

---

## Gaps in IBM i COBOL Tooling

This is a well-known pain point in the IBM i community. Here's a structured view of what is largely **absent** from both the platform and the vendor ecosystem:

---

### 🧠 Static Analysis & Code Quality

| Gap | Detail |
| ----- | -------- |
| **Linting / style enforcement** | No widely adopted COBOL linter for IBM i (comparable to ESLint, Checkstyle, etc.). The z/OS world has IBM ADDI; IBM i has nothing equivalent. |
| **Dead code detection** | No tooling to find unreachable paragraphs, unused copybooks, or obsolete data items at scale. |
| **Complexity metrics** | No cyclomatic complexity or maintainability index tooling native to the platform. |
| **Copybook dependency graphing** | Tracking which programs use which copybooks across a large codebase requires custom scripting. |

---

### 🧪 Testing

| Gap | Detail |
| ----- | -------- |
| **Unit testing frameworks** | There is no mature, widely used unit testing framework for IBM i COBOL. The z/OS world has [IBM Z Unit Test](https://www.ibm.com/docs/en/developer-for-zos) (zUnit); IBM i has no equivalent. |
| **Mocking / stub generation** | No tooling to mock DB2 for i calls, file I/O, or program calls for isolated unit tests. |
| **Code coverage** | No COBOL-aware code coverage instrumentation on the platform. |
| **Regression test automation** | Test automation is typically hand-rolled via CL scripts; no COBOL-native test runner exists. |

---

### 🔄 Refactoring & Modernization

| Gap | Detail |
| ----- | -------- |
| **Automated refactoring tools** | No IBM i equivalent of watsonx Code Assistant for Z (which targets z/OS COBOL → Java). IBM i COBOL modernization is largely manual. |
| **Paragraph/section extraction** | No tooling to assist in breaking up large monolithic programs into subroutines or service programs. |
| **Copybook consolidation** | No tooling to identify duplicate or near-duplicate copybooks and consolidate them. |
| **COBOL → RPG IV or free-form migration** | No assisted translation between COBOL and modern RPG, despite both being first-class IBM i languages. |

---

### 🔍 Source Management & Search

| Gap | Detail |
| ----- | -------- |
| **Semantic code search** | No cross-program semantic search (e.g., "find all programs that read file X using a specific key"). WRKOBJ and STRPDM are limited text tools. |
| **Call graph / impact analysis** | While RDi (Rational Developer for i) has some cross-reference capability, it is expensive, IDE-bound, and not scriptable. No standalone CLI impact analysis tool exists. |
| **Program-to-database cross-reference** | No automatic tool to map which COBOL programs access which DB2 for i tables/columns. |

---

### 🛠️ Developer Experience & IDE Support

| Gap | Detail |
| ----- | -------- |
| **Language Server Protocol (LSP) support** | The z/OS COBOL community has IBM Z Open Editor (VS Code) with LSP. IBM i COBOL has **Code for IBM i** (VS Code extension) for general IBM i development, but COBOL-specific LSP features (hover, go-to-definition across copybooks, diagnostics) are rudimentary compared to the z/OS toolchain. |
| **AI-assisted code completion** | watsonx Code Assistant for Z is z/OS-only. No AI code assistant is specifically trained on or targeted at IBM i COBOL dialects (`PROCESS` options, embedded SQL styles, `EVAL-CORR`, `FORMAT DATE`, etc.). |
| **Debugger integration with modern IDEs** | Debugging IBM i COBOL typically still requires 5250 terminal sessions or the IBM i Debugger within RDi, which is a heavyweight, licensed product. |

---

### 🚀 CI/CD & DevOps

| Gap | Detail |
| ----- | -------- |
| **Build system integration** | IBM i lacks a standard equivalent to Maven, Gradle, or Make for COBOL. Tools like **Bob** (IBM i Build) and **ARCAD** exist but adoption is uneven and documentation is sparse compared to the broader ecosystem. |
| **Artifact management** | No standard package/artifact repository for compiled IBM i COBOL service programs or modules. |
| **Pipeline-native compile/test** | Most CI/CD pipelines for IBM i are adapted workarounds (e.g., PASE-based scripting) rather than native tooling. |

---

### 📊 Documentation Generation

| Gap | Detail |
|-----|--------|
| **Automated documentation** | No Javadoc/Doxygen equivalent for IBM i COBOL that can generate navigable HTML documentation from source annotations. |
| **Data flow documentation** | No tooling to auto-document how data moves through WORKING-STORAGE across paragraphs or program calls. |

---

### Summary

The fundamental problem is that IBM's investment in COBOL tooling (ADDI, watsonx Code Assistant for Z, Z Open Editor) is **z/OS-centric**. IBM i COBOL, despite running on Power Systems hardware that IBM actively invests in, is treated more like a legacy language than a first-class modern development target. The community fills gaps with custom scripts, expensive boutique vendor tools (ARCAD, Softlanding, etc.), or simply tolerates the gaps. The closest thing to a bright spot is the VS Code **Code for IBM i** extension ecosystem, but it doesn't yet close the testing, analysis, or AI-assistance gaps.

---

### 👤 User

It sounds like an IBM i COBOL linter would be a good open source project.

---

### 🤖 Assistant

Yes, it would be a genuinely useful project — and the gap is real. Let me think through what it would actually entail.

---

## What an IBM i COBOL Linter Would Need

### 🏗️ Parsing Challenges

IBM i COBOL has dialect-specific features that make off-the-shelf COBOL parsers a poor fit:

- **`PROCESS` statement** (compiler directives at the top of source, IBM i-specific)
- **Fixed-format vs. free-format** — IBM i supports both, and free-format (`>>FREE` / `>>FIXED`) can appear mid-source
- **Embedded SQL** (`EXEC SQL ... END-EXEC`) with DB2 for i syntax quirks
- **Embedded CICS** is rare on IBM i but possible
- **`COPY` with `REPLACING`** — copybook resolution requires knowing the library list at the time of compilation, which is a runtime/environment concern
- **Sequence numbers in columns 1–6** — present in source physical file members, absent in IFS stream files
- **`/COPY` and `/INCLUDE`** directives** (IFS-style copybook includes, different from `COPY ... OF`)

Existing open-source COBOL parsers (e.g., **koopa**, **GnuCOBOL**'s parser, **Eclipse COBOL** via Che4z) target IBM Enterprise COBOL for z/OS primarily. They would need substantial adaptation.

---

### 📐 Rule Categories Worth Implementing

A useful MVP rule set would cover:

| Category | Example Rules |
| ---------- | -------------- |
| **Style** | Paragraph names in UPPER-CASE, consistent indentation, `STOP RUN` only in main program |
| **Maintainability** | Maximum paragraph length, maximum nesting depth of `PERFORM ... THRU`, flag use of `ALTER` (obsolete) |
| **Correctness** | Unused `WORKING-STORAGE` items, undeclared copybooks, `MOVE` between incompatible picture clauses |
| **IBM i specifics** | Flagging `CALL program-name` vs. `CALL 'program-name'` (dynamic vs. static binding implications), use of `TRANSACTION` file I/O (5250 workstation files) |
| **SQL hygiene** | Host variable type mismatches, missing `SQLCA` declaration, unhandled SQLCODE values |
| **Obsolete language** | `ALTER`, `GO TO` without qualification, `EXAMINE`, level-77 items where level-01/05 suffices |

---

### 🔧 Architecture Considerations

```mermaid
graph TD
    A[Source Member / IFS File] --> B[Tokenizer / Lexer]
    B --> C[Preprocessor: COPY expansion, PROCESS opts]
    C --> D[Parser → AST]
    D --> E[Rule Engine]
    E --> F[Diagnostic Output]
    F --> G1[CLI: JSON / text]
    F --> G2[LSP: VS Code diagnostics]
```

The LSP integration path is the most valuable end goal — it would plug directly into the existing **Code for IBM i** VS Code extension ecosystem.

---

### 🌍 Ecosystem Fit

- **Language**: The parser/engine could be written in **TypeScript/Node.js** to align with the existing Code for IBM i extension stack, or **Java** to align with how IBM's own COBOL tools (RDi, ADDI) are built
- **Source access**: IBM i source can be accessed via the **QSYS2** SQL views or via **IFS** — both are reachable over SSH/ODBC, so the linter could run off-platform in a CI/CD pipeline
- **Integration point**: The **Code for IBM i** VS Code extension already has an API for contributing diagnostics; a linter LSP server could hook in there
- **Comparable project**: The [**IBM Z Open Editor**](https://github.com/IBM/zopeneditor-about) (open source) includes COBOL language support — its grammar files could be a starting point, but z/OS dialect assumptions would need to be stripped out

---

### ⚠️ Hard Problems

1. **Copybook resolution at lint time** — without a live IBM i connection and the actual library list, you can't fully resolve all `COPY` members. You'd need a configuration file to map library lists or search paths.
2. **Compiler option sensitivity** — many IBM i COBOL behaviors depend on `PROCESS` options (e.g., `NOSTDTRUNC`, `MONOPRC`, `DATEDIT`). A linter that ignores these will produce false positives.
3. **Mixed fixed/free format** — handling `>>FREE` and `>>FIXED` toggles mid-file is genuinely tricky in a lexer.
4. **Community fragmentation** — the IBM i COBOL developer community is small, dispersed, and not deeply engaged in open source tooling (yet). Building adoption would be as hard as building the tool.

---

### 🔗 Where to Start

The most practical starting point would be to look at:

- [**GnuCOBOL**](https://gnucobol.sourceforge.io/) — open source compiler with a full parser; its grammar is ANTLR-adaptable
- [**che-che4z-cobol-language-support**](https://github.com/eclipse-che4z/che-che4z-cobol-language-support) — Eclipse/Broadcom's open-source COBOL LSP, z/OS-focused but potentially forkable
- The **Code for IBM i** VS Code extension ([`halcyon-tech/vscode-ibmi`](https://github.com/halcyon-tech/vscode-ibmi)) — to understand the diagnostics API surface

It's a project with a clear need, a reachable scope for an MVP, and a community that would genuinely benefit. The IBM i open source community (centered around the **IBMiOSS** GitHub org and the **COMMON** user group) would be the natural audience for early adoption.

---

### 👤 User

Could you and I author such a project that extends Code for i?

---

### 🤖 Assistant

That's an exciting idea, and yes — it's something we could genuinely work on together. Let me be straightforward about what I can and can't contribute, and what the collaboration would look like.

---

## What I Can Do Well

- **Design the architecture** — AST shape, rule engine interface, diagnostic reporting
- **Write the parser/lexer** — tokenizer for fixed-format and free-format IBM i COBOL, handling `>>FREE`/`>>FIXED` transitions, sequence number stripping, `PROCESS` statement parsing
- **Implement lint rules** — write and test individual rule functions against an AST
- **Write TypeScript** — the Code for IBM i ecosystem is TypeScript/Node.js, which is well within my capability
- **Write tests** — unit tests for parser edge cases and rule behavior using real COBOL snippets
- **Draft documentation** — README, contributing guide, rule reference docs
- **Review and iterate** — you write something, I analyze it, suggest improvements, spot bugs

---

## What I Cannot Do

- **Run code** — I can't execute the TypeScript, run the test suite, or validate that the LSP actually connects to VS Code. You'd need to do all build/test/run steps.
- **Connect to a live IBM i system** — I can't test against real source members, real library lists, or real compiler behavior. You'd be the ground-truth validator for IBM i-specific behavior.
- **Know every IBM i COBOL edge case** — you likely have more practical IBM i COBOL experience than I can claim. I'll make mistakes on platform specifics; you'd need to catch them.
- **Maintain the project** — I have no persistent memory between sessions. Each session I'd need context re-established (though the codebase itself would be the context).

---

## What the Collaboration Would Look Like

```mermaid
graph LR
    A[You: IBM i expertise\nTest on real system\nProject direction] <--> B[Me: Code drafting\nArchitecture\nRule implementation\nDocumentation]
    B --> C[Codebase in workspace]
    C --> A
```

A natural division of labor:

- **You** bring IBM i COBOL knowledge, access to a real system for testing, and project decisions
- **I** draft the code, design the structures, implement rules, write tests
- **You** run it, break it, correct my IBM i assumptions, guide priorities

---

## Suggested Starting Shape

Given the Code for IBM i extension ecosystem, the project would likely be:

1. **A standalone npm package** — `@ibmi-oss/cobol-lint` or similar — containing the parser and rule engine, usable as a CLI
2. **A VS Code extension** — thin wrapper that calls the package and reports diagnostics through the Code for IBM i API or directly as a VS Code language diagnostic provider
3. **Optionally an LSP server** — if we want editor-agnostic support (Neovim, etc.) eventually

The **CLI-first approach** is the right MVP: it works in CI/CD pipelines, it's testable without VS Code, and the VS Code integration can come later.

---

## Before We Start

A few things worth agreeing on before writing any code:

1. **Scope of MVP** — parser only? Parser + a small rule set? Which rules first?
2. **Source format** — IFS stream files only, or also QSYS source physical file members (which have the sequence number / date columns)?
3. **Language for the tool** — TypeScript (fits Code for IBM i ecosystem) or something else?
4. **Where does the project live** — your GitHub, an org, here in the workspace first?
5. **Your IBM i COBOL background** — what dialect features do you use day to day? That should shape which rules matter most.

If you want to start, switching to **Agent mode** would let me actually scaffold the project. In Ask mode I can design and plan, but I can't write any files.
