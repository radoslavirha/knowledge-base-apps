---
type: agent-guide
description: "How to work in this repository: its checks, shared packages, skills, configuration rules and release."
tags: [tsed, ui, mcp, knowledge-base, local-dev]
---

# AGENTS.md — AI Agent Instructions

pnpm monorepo of three apps that index and serve markdown knowledge bases: a Ts.ED API (`apis/`), an MCP server (`mcp/`)
and a React UI (`ui/`). A fourth member is the GitHub workflow that knowledge bases call (`actions/`). TypeScript as ESM on
Node.js 24, React 19 with Vite, Vitest, Changesets. The packages they share with other apps come from [`toolkit-hub`](https://github.com/radoslavirha/toolkit-hub).

## Where agent files live

Skills and rules written in this repository live in `.apm/`: `skills/<name>/SKILL.md` and
`instructions/<name>.instructions.md`. `apm install` copies them into `.claude/`. For another target than `claude` it
writes `.agents/` and `.github/instructions/`. Run it after cloning.

The skill of a `@radoslavirha/*` package comes with the package. `pnpm install` links it into `.claude/skills/`, always in
the installed version.

- **Never edit a file in those three folders.** They are generated and ignored by git, so the edit is lost with the
  next install. Change the source and run `apm install`.
- **A toolkit package that is new here needs `pnpm approve <package>` once,** else its skill is not linked. How that works,
  and what to do when a link is missing: `adopting-toolkit-hub` skill.
- `apm.yml` is changed through the `apm` command only. Leave `--target` out: the files of a further target go into
  `apm.lock.yaml`, and a later `apm install` does not take them out.
- **The conventions for code are path-scoped rules.** Claude Code loads them with the first matching file, in subagents
  too. Nothing loaded, because `.claude/rules/` is missing or you use another tool: read the matching file in
  `.apm/instructions/` before you write code.

| Rule | For |
| --- | --- |
| `typescript` | Source of every member |
| `tsed-api` | Source of the API and the MCP server |
| `react-ui` | Source of the UI |
| `ui-design` | Components and stylesheets of the UI |
| `tsed-testing` | Specs of the API, the MCP server and the shared workflow |
| `react-testing` | Specs of the UI |

Each `CLAUDE.md` is the one line `@AGENTS.md`. The `AGENTS.md` of a member holds only what is special there.

## Prerequisites

| Tool | Needed for | Check |
| --- | --- | --- |
| `pnpm` 12 and Node 24 | everything | `pnpm -v && node -v` |
| GitHub Packages token in pnpm's global config | `pnpm install`: `@radoslavirha/*` comes from there. Set up once per machine: [Getting started](docs/README.md#getting-started) | `pnpm view @radoslavirha/utils version` |
| Docker, running | tests of `knowledge-base-api`, unit specs included (Postgres), and of `knowledge-base-ui` (nginx) | `docker info >/dev/null` |
| `apm` | installing the skills and rules of this repository | `apm --version` |
| `gh`, signed in | GitHub | `gh auth status` |

**Never bump `@radoslavirha/*` in the `pnpm-workspace.yaml` catalog by hand.** Renovate does it, and merges minor and
patch releases itself; `renovate.json` says how. Other dependencies are bumped by hand, on purpose, except
`@secretlint/*`: Renovate opens the pull request, a person merges it.

## Shared packages

- **What is wrong with one is fixed in `toolkit-hub`,** never with a copy or a workaround here.
- **An update reaches production only with a changeset for the apps that use the package.** Renovate's pull requests have
  none, so a merged fix waits until somebody adds one. That includes a security fix in `auth` or `tsed-auth`.
- **An update of `knowledge-base-links` gets a changeset for `knowledge-base-api` and `knowledge-base-actions`.** Released
  for one alone, the API and the shared workflow resolve the same link differently.
- **To try a change before its release,** build the package in `toolkit-hub`, run `pnpm pack` in its folder, and name the
  archive in `pnpm-workspace.yaml`, then `pnpm install`. Never commit it:

  ```yaml
  overrides:
    '@radoslavirha/utils': file:/absolute/path/radoslavirha-utils-0.12.0.tgz
  ```

## Checks

`<member>` is a path such as `apis/knowledge-base-api`.

| For | Command |
| --- | --- |
| Types | `pnpm --filter ./<member> exec tsc --noEmit` |
| Lint | `pnpm --filter ./<member> lint` |
| Tests of one member | `pnpm --filter ./<member> test` |
| One test file | `pnpm --filter ./<member> exec vitest run src/<file>.spec.ts --coverage.enabled=false` |
| Before a pull request | `pnpm verify`: lint, build and all tests. Needs Docker |

- **`pnpm build`, `pnpm lint` and `pnpm test` in the root go through Turborepo.** Where neither a member nor anything it
  depends on changed, it repeats the result from its cache. To run the tests again, use the command for one member.
- **Turborepo compares the files of the member only, and hides environment variables.** A test that reads a file outside its
  member needs it among the `inputs` in a `turbo.jsonc` of the member, and a variable belongs under `env`. Else
  the result stays the old one. [What CI checks](docs/README.md#what-ci-checks) follows from the same files.
- Without `--coverage.enabled=false` a single file fails on the coverage threshold although its tests pass.
- **A bug fix needs a test that fails without it.** Prove it with `bash scripts/check-regression-test.sh`.
- **`examples/handbook/` is checked twice:** the API's tests index it, and the CI job `Sample knowledge base` runs the shared
  workflow on it. After a change to it, [write its roadmap again](actions/knowledge-base-actions/README.md#development).
- **A test run prints nothing but the reporter.** `silent: 'passed-only'` in each `vitest.config.ts` hides the log lines
  of passing tests. Any other warning (React `act()`, a library's notice) is fixed at its source. Vitest hides more when
  an agent runs it; to see everything: `env -u CLAUDECODE -u AI_AGENT pnpm vitest run --silent=false`.

## Skills

| Task | Skill |
| --- | --- |
| An app's `README.md`, `CONFIGURATION.md`, the diagram in `docs/KNOWLEDGE.md` | `updating-docs` |
| A timer, poller, listener, command or startup task | `instrumenting-entry-points` |
| Auth in the UI, an update of `@radoslavirha/react-auth` | `verifying-auth-in-browser` |

**Before writing code against a `@radoslavirha/*` toolkit package, load its skill** (`using-*`, `adopting-toolkit-hub`):
it documents the current API and the traps left by renames.

**Before editing the root `Dockerfile`,** read [Image rules](docs/README.md#image-rules).

**Reasons and past decisions** live in a private knowledge base, not here. Use the global `knowledge-base` skill before
you change something that looks odd or propose a design again.

## Generic apps

Docs and config descriptions of an app never name a deployment's instances, clients or hosts: use placeholders. No code
names a particular knowledge base, its folders or its frontmatter either.

This repository is public, so examples, tests, skills and development configuration name no real host or address: use
`example.com` and `192.0.2.0/24`. The hosts the UI needs for development go into its `public/config.json`, which is not
in git, never into `public/config.example.json`.

## Authentication

`@radoslavirha/auth` decides, `@radoslavirha/tsed-auth` guards the request: `using-auth` and `using-tsed-auth` skills. Never
add a way to switch auth off: no mode, no flag, no permissive verifier. Tests use an inline key in `config/test.json`.

## Health checks

The API and the MCP server serve `/health/live`, `/health/ready` and `/health` through `@radoslavirha/tsed-health`. Load the
`using-tsed-health` skill before touching a check: a wrong one is skipped silently.

## Instrumenting entry points

HTTP opens its own traces. **Anything else that starts work must open one itself** (timer, poller, listener, command,
`$onInit` task), or its calls become traces without a parent and its log lines lose `trace_id`. The
`instrumenting-entry-points` skill says how.

## Configuration

The API and the MCP server read `config/<NODE_ENV>.json` (`localhost`, `test`) with the
[config](https://www.npmjs.com/package/config) library, validated by a Zod schema (`using-tsed-configuration` skill).
`config/custom-environment-variables.json` is optional and maps environment variables onto keys. The UI reads
`config.json` at start.

### Configuration backward compatibility

Configuration is a versioned contract. During a rollout a new ConfigMap can arrive before the old pods are gone, so old
and new versions read the same file.

- Add keys; remove an old one only after every workload runs a version that no longer needs it.
- Never reject unknown keys at runtime: that stops older versions. Strict on purpose are the method names under `auth`,
  where a typo would leave a route without a verifier, and the `headers` and `queryParams` entries of an HTTP provider. A
  new key there stops every version that does not know it.

### Environment-specific values come from configuration

Write every app as if several environments shared one Postgres and one Ollama, **even when it is deployed to one**. Another
environment is then deploy work only, never a code change.

- **Configurable, never a literal:** whatever would collide or differ between two environments. Connection details, the
  **database name and user**, external base URLs, auth issuers and audience.
- **Fixed is fine** inside the app's own database: tables, the migrations table, advisory lock keys. Two environments
  never share one database.

## Doc frontmatter

`README.md`, `AGENTS.md`, `docs/*.md` and the `README.md` of every member start with YAML frontmatter; a member's
`AGENTS.md` needs none. Keep it true when the doc changes.

- `type`: `repository` (root README), `agent-guide` (AGENTS.md), `component` (a member's README), `reference`, `guide` or
  `proposal`
- `description`: one sentence on what the doc covers today
- `tags`: lowercase kebab-case, capabilities (`auth`) and systems it talks to (`postgres`). Reuse a tag another doc has
- `component`: the package or app name, only with `type: component`

## Versioning and release

- A change that ships gets a changeset. `pnpm changeset` is interactive; otherwise write `.changeset/<slug>.md` by hand:
  frontmatter `"<package name>": patch|minor|major`, then one line.
- `.github/workflows/release.yaml` builds each app with a changeset into `ghcr.io/radoslavirha/<name>` and writes its image
  tag to the place in the `homelab` repository that the app's `deploy.json` names. The deployment waits for the owner's
  approval.
- A changeset for `knowledge-base-actions` builds no image. After the same approval the major tag (`v1`) moves to the
  release, and with it every knowledge base that calls the shared workflow.
