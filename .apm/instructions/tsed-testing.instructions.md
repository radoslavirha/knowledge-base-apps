---
description: "Ts.ED + Vitest testing conventions for this monorepo. Use when writing or reviewing tests for the API and the MCP server (services, handlers, mappers, controllers, repositories) or for the shared workflow under actions."
applyTo: "{actions,apis,mcp}/**/*.spec.ts"
---

# Ts.ED Testing Conventions

The shared workflow under `actions/` has no Ts.ED: its specs create a class with `new`, and only the sections on
Vitest imports and file naming hold for it.

## Vitest imports

Always import test utilities explicitly from `vitest`:

```ts
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
```

## What gets a spec

Every service, repository, mapper and endpoint has its own `<ClassName>.spec.ts`, and so does any
plain class with logic of its own (a parser, a state machine). Handlers are the exception: their
behaviour is covered by the controller integration tests (below). A class covered only indirectly —
through the integration test of something that uses it — still needs its own spec.

## Unit tests — with DI container

Ts.ED is DI-based. All `@Service`, `@Injectable`, `@Controller` and `@Provider` classes must be resolved via the DI container, never instantiated with `new` in tests.

Lint enforces this: a `no-restricted-syntax` block in each `eslint.config.mjs` rejects `new XService()` / `XRepository` /
`XMapper` / … in spec files (`Fake…` test doubles exempt).

Override configuration with a spy on the getter — the provider hands out a deep clone, so mutating
`configService.config` changes nothing:

```ts
vi.spyOn(configService, 'config', 'get').mockReturnValue({ ...configService.config, indexer: { ...configService.config.indexer, enabled: true } });
```

Importing `@radoslavirha/tsed-auth` registers its `AuthenticationService` provider, which
`PlatformTest.create` cannot build without the app's `AuthProvider`. Token helpers (`TestTokenMinter`,
`TestAgentAuthenticator`) come from `@radoslavirha/tsed-auth/testing`, which registers nothing. A unit spec
whose provider injects `PrincipalService` imports `'../providers/AuthProvider.js'` for its side effect, and sets the caller
with a spy:

```ts
vi.spyOn(PlatformTest.get<PrincipalService>(PrincipalService), 'require').mockReturnValue(principal);
```

### PlatformTest.create — for services and mappers

```ts
import { PlatformTest } from '@tsed/platform-http/testing';
import { describe, beforeEach, afterEach, expect, it } from 'vitest';
import { FacetService } from './FacetService.js';

describe('FacetService', () => {
    let service: FacetService;

    beforeEach(PlatformTest.create);
    beforeEach(() => {
        service = PlatformTest.get<FacetService>(FacetService);
    });
    afterEach(PlatformTest.reset);

    it('does something', async () => {
        // ...
    });
});
```

Use `vi.spyOn` to override behaviour of injected dependencies:

```ts
beforeEach(() => {
    vi.spyOn(consoleLike._stdout, 'write').mockImplementation(() => true);
});
afterEach(() => vi.restoreAllMocks());
```

### Postgres — for repositories and anything that needs the schema

`knowledge-base-api` starts one container for the run (`globalSetup`) and gives each spec file a
database of its own (`setupFiles`, before the file's imports load the config). So its unit specs need Docker too. `PlatformTest.create`
then migrates it like a booting pod, so a repository spec runs against the real schema:

```ts
beforeEach(PlatformTest.create);
beforeEach(async () => {
    documents = PlatformTest.get<DocumentRepository>(DocumentRepository);
    await TestSeed.truncateIndex();
});
```

Never mock the database for a repository: the SQL is the thing under test.

## Test data

### Domain models — CommonUtils.buildModelStrict

Always use `CommonUtils.buildModelStrict` (or `buildModelPartial` / `buildModelCore`) from `@radoslavirha/utils`. Never use `new` or object literals:

```ts
const hit = (id: string, demoted = false): SearchHitDTO => CommonUtils.buildModelStrict(SearchHitDTO, {
    id,
    kb: 'development',
    externalId: `raw/${id}.md`,
    // … every other field
    demoted
});
```

### expect.assertions

Declare `expect.assertions(n)` at the top of async tests to guard against silent promise resolution:

```ts
it('refuses a request without a credential', async () => {
    expect.assertions(1);

    expect((await request.get('/search').query({ q: 'pods' })).status).toBe(401);
});
```

## Integration tests — controllers

Handlers are **not** tested directly. Their behaviour is covered by controller-level integration tests that exercise the full HTTP stack via `PlatformTest.bootstrap` + `SuperTest`.

Integration test files are **co-located** with the controller or server they test:
- `SearchController.integration.spec.ts` next to `SearchController.ts`
- `Server.integration.spec.ts` next to `Server.ts`

Replace what lies outside the app, never the handler, so that the whole chain controller → handler → service runs. In
`knowledge-base-api` the outside is a fake from `src/test/` (`FakeGitHubEndpoint`, `FakeOllamaEndpoint`), and
`TestServers.indexed()` starts the server on a database that already holds documents:

```ts
describe('SearchController (integration)', () => {
    let request: SuperTest.Agent;

    beforeEach(async () => {
        ({ request } = await TestServers.indexed());
    });
    afterEach(PlatformTest.reset);

    it('refuses a valid token without the reader role with 403, not 401', async () => {
        expect.assertions(1);

        const response = await request.get('/search').query({ q: 'pods' })
            .set('Authorization', `Bearer ${await TestTokens.noRole()}`);

        expect(response.status).toBe(403);
    });
});
```

The expected response values (e.g. computed URLs) come from the **real test config** (`config/test.json`).
Do not assert against hand-crafted expected strings that bypass real mapper logic — let the mapper run for real.

## Don't test the framework

Never add tests for framework decorators (`@MinLength`, `@Required`, `@Enum`, ...) or other behaviour Ts.ED or Ajv already guarantees. Test our own logic only. A validation-only bugfix (adding a decorator) needs no regression test.

## File naming

- Unit test: `<ClassName>.spec.ts` — co-located with source file
- Integration test: `<ClassName>.integration.spec.ts` — co-located with the controller or `Server.ts`
- One spec per source file: new tests go into the existing `<ClassName>.spec.ts`, inside the matching
  `describe`. Never add a second spec for the same source file (`<ClassName>.bug.spec.ts`, ...)

## Coverage exclusions

Exclude the following from unit-test coverage (covered by integration tests or not applicable):
- `src/models/**` — schema-only decorator classes
- `src/otel/**` — bootstrap code
- `src/index.ts` and other entry points
