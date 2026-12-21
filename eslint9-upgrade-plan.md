# ESLint 9 upgrade plan

Upgrade `packages/cobolinti` from ESLint 8 (legacy `.eslintrc` config) to ESLint
9 (flat config). Jest is out of scope until Jest 30 reaches a stable release.

## Background

ESLint 8 reached end-of-life in October 2024. The current setup pulls in a chain
of deprecated/vulnerable transitive dependencies (`flat-cache` → `rimraf` →
`glob`) that account for the remaining 30 moderate audit findings. ESLint 9
removes that chain entirely.

The migration has two hard requirements:

1. Replace the `.eslintrc.cjs` legacy config with a flat `eslint.config.mjs`
   file.
2. Upgrade `@typescript-eslint` from v7 to v8, which is the first version with
   full flat-config support.

---

## Sub-task 1: Upgrade ESLint and typescript-eslint packages

**Status:** `[x] done` — installed eslint@9.39.5, @typescript-eslint/eslint-plugin@8.76.0, @typescript-eslint/parser@8.76.0

**Intent:** Update the version pins in
[`packages/cobolinti/package.json`](packages/cobolinti/package.json) so that
`eslint@9`, `@typescript-eslint/eslint-plugin@8`, and
`@typescript-eslint/parser@8` are installed. Remove `@types/jest` only if Jest
30 built-in types are confirmed available; otherwise leave it.

**Expected outcomes:**

- `packages/cobolinti/package.json` devDependencies reflect the new versions.
- `npm install` resolves without errors.
- The `flat-cache`/`rimraf`/`glob` audit chain is gone from `npm audit` output.

**Todo list:**

- [ ] In `packages/cobolinti/package.json`, change `"eslint"` to `"^9.x"` (use
  latest stable 9.x at time of implementation).
- [ ] Change `"@typescript-eslint/eslint-plugin"` to `"^8.x"`.
- [ ] Change `"@typescript-eslint/parser"` to `"^8.x"`.
- [ ] Run `npm install` from the workspace root and confirm no peer-dependency
  errors.

**Relevant context:**

- File: [`packages/cobolinti/package.json`](packages/cobolinti/package.json)
- Current pins: `eslint@^8.57.0`, `@typescript-eslint/*@^7.13.0`

---

## Sub-task 2: Replace `.eslintrc.cjs` with flat `eslint.config.mjs`

**Status:** `[x] done` — created `eslint.config.mjs`, deleted `.eslintrc.cjs`, lint produces same output as before

**Intent:** ESLint 9 no longer reads `.eslintrc.*` files. The existing config in
[`packages/cobolinti/.eslintrc.cjs`](packages/cobolinti/.eslintrc.cjs) must be
translated to the new flat-config format and written as
`packages/cobolinti/eslint.config.mjs`. The old file is then deleted.

The new config must preserve the same rules:

- Parser: `@typescript-eslint/parser` with `project: './tsconfig.json'`
- Plugin: `@typescript-eslint`
- Extends: `eslint:recommended` + `plugin:@typescript-eslint/recommended`
- Rules: `@typescript-eslint/no-explicit-any: warn`,
  `@typescript-eslint/explicit-function-return-type: warn`
- Environment: Node, ES2022

In flat-config style, `env` and `extends` are replaced by explicitly importing
the config objects from `@typescript-eslint/eslint-plugin` and
`@eslint/js`. The `parser` is set via `languageOptions.parser`.

**Expected outcomes:**

- `eslint.config.mjs` exists at `packages/cobolinti/`.
- `.eslintrc.cjs` is deleted.
- Running `npm run lint` from `packages/cobolinti` exits 0 (or only emits the
  same warnings as before — no new errors).

**Todo list:**

- [ ] Create `packages/cobolinti/eslint.config.mjs` using the flat-config API
  (import `@eslint/js`, `typescript-eslint`, set `languageOptions.parser`,
  apply the same two custom rules).
- [ ] Delete `packages/cobolinti/.eslintrc.cjs`.
- [ ] Run `npm run lint` and confirm it passes.

**Relevant context:**

- File to delete:
  [`packages/cobolinti/.eslintrc.cjs`](packages/cobolinti/.eslintrc.cjs)
- File to create: `packages/cobolinti/eslint.config.mjs`
- The `tsconfig.json` path referenced by `parserOptions.project` becomes
  `languageOptions.parserOptions.project` in flat config.
- `@typescript-eslint` v8 exports a `config()` helper that simplifies flat
  config authoring. Prefer using `tseslint.config(...)` from
  `typescript-eslint` (the unified entry-point package) if available, otherwise
  compose manually.

---

## Sub-task 3: Update the lint script

**Status:** `[x] done` — changed lint script to `"eslint src"`

**Intent:** The `lint` script currently passes `--ext .ts` which is an ESLint 8
flag that does not exist in ESLint 9. Flat config handles file extension
matching via the `files` glob in the config itself.

**Expected outcomes:**

- The `lint` script in
  [`packages/cobolinti/package.json`](packages/cobolinti/package.json) no
  longer passes `--ext .ts`.
- `npm run lint` from the workspace root exits 0.

**Todo list:**

- [ ] In `packages/cobolinti/package.json`, change the `lint` script from
  `"eslint src --ext .ts"` to `"eslint src"` (or `"eslint ."` if `files` globs
  in the flat config are used instead of a directory argument).
- [ ] Run `npm run lint` from the workspace root and confirm it passes.

**Relevant context:**

- File: [`packages/cobolinti/package.json`](packages/cobolinti/package.json),
  `scripts.lint` field.

---

## Sub-task 4: Verify full build and test suite still pass

**Status:** `[x] done` — build clean, 158/158 tests pass, 25 moderate vulns remain (0 high)

**Intent:** Confirm the upgrade did not break TypeScript compilation or the
existing Jest tests. ESLint plugin/parser version changes can occasionally
affect the TypeScript type information used by rules, so a clean build
verification is required.

**Expected outcomes:**

- `npm run build` exits 0 for all workspaces.
- `npm test` exits 0 for `packages/cobolinti` (Jest 29 is unchanged).
- `npm audit` shows 0 high-severity findings and reduced moderate count.

**Todo list:**

- [ ] Run `npm run build --workspaces --if-present` and confirm exit 0.
- [ ] Run `npm test` in `packages/cobolinti` and confirm all tests pass.
- [ ] Run `npm audit` and record the final vulnerability count.

**Relevant context:**

- Test files live under `packages/cobolinti/tests/`.
- Build output goes to `packages/cobolinti/dist/`.
