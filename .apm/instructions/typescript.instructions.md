---
description: "TypeScript conventions for every member of this monorepo: ESM imports, classes instead of functions, one class per file, enums, guards from @radoslavirha/utils. Use when writing or reviewing any TypeScript under actions, apis, mcp or ui."
applyTo: "{actions,apis,mcp,ui}/**/src/**/*.{ts,tsx}"
---

# TypeScript conventions

- **ESM** imports with an explicit `.js` extension: `import { Foo } from './Foo.js'`. Under `actions/` it is `.ts`,
  because Node.js runs the source itself.
- Every class member has a visibility modifier.
- **Toolkit-hub before own logic.** Look for it in the `@radoslavirha/*` packages first, and load the package's skill.

## Classes, not functions

Logic lives in classes: a provider, or a plain class with methods where dependency injection does not reach (config
preprocessing, state of one call such as `GithubSlugger`). No exported functions that hold logic, no
modules of arrow functions, no free helpers beside a class. The only exceptions, kept few and small:

- decorator factories (`@RequireRole(level)`), which TypeScript requires to be functions;
- Zod schema constants, and the callbacks passed inline to `z.preprocess`, `.refine` and `.transform`. A callback with
  more than one expression delegates to a class method;
- bootstrap code in `index.ts` and other entry points;
- what a framework requires to be a function: React components and hooks, a migration's `up` and `down`, Vitest's
  `setup` and `teardown`;
- short helpers inside one spec file, never exported. Shared test helpers are classes (`TestTokens`).

## One class per file

The file is named after the class. This covers DTOs, response models and test doubles (`src/test/FakeX.ts`), not only
providers.

- An interface or type that only this class uses may sit beside it (`RunRequest` next to `IndexingLoopService`).
- A second class may not: no helper, no nested response model, no fake. A helper class that is not a provider gets its
  own file in a folder named for what it serves (`src/markdown/GithubSlugger.ts`).

## Enums

Not under `actions/`, where Node.js cannot strip them: use a union of strings.

One enum per file, `<Name>.enum.ts`. Members and the type are `PascalCase`, **values `UPPER_SNAKE_CASE`**:

```ts
export enum RunOutcome {
    Success = 'SUCCESS',
    Interrupted = 'INTERRUPTED'
}
```

- **Exception:** an enum that mirrors an external format has that format's values, whatever their casing. This covers the
  DTO enums under `endpoints/*/dto/` and `storage/*/dto/` (`GitHubFileStatusDTO.Added = 'added'`). A model enum it maps to
  follows the rule.
- Two older enums have lowercase values (`McpAuthType`, `SwaggerDocs`). They stay until there is an occasion: values are
  part of routes, config keys and stored data.

## Guards and helpers from `@radoslavirha/utils`

Only for members with `@radoslavirha/utils` in their `package.json`. The UI and the shared workflow have none and use the raw checks.

No raw `=== undefined`, `=== null`, `typeof`, `Array.isArray`. The `using-utils` skill has the full table; most common:

| Instead of | Use |
| --- | --- |
| `x === undefined` / `x !== null` / `x == null` | `CommonUtils.isUndefined(x)` / `notNull(x)` / `isNil(x)` |
| `if (match)` on a nullable | `CommonUtils.notNull(match)` |
| `s === ''`, `s.trim() === ''`, `typeof s === 'string' && s.trim()` | `StringUtils.isNotEmpty(s)` |
| `list.length === 0` | `CommonUtils.isEmpty(list)` |
| `value ?? 'fallback'` for a config string or number | `DefaultsUtil.string` / `DefaultsUtil.number` |
| `JSON.parse(JSON.stringify(x))` | `ObjectUtils.cloneDeep(x)` |

`lint` in the API and the MCP server runs with `--max-warnings 0`, so a `PreferUtils` warning fails it. The linter does not
see empty strings, truthiness and `.length`: those rows hold all the same.

`map.get(key) ?? []` stays as it is: `ArrayUtils.toArray` has no overload for `T[] | undefined`.
