---
type: guide
description: "How to set the repository up on a local computer, what CI checks for a change, and how to build the Docker images of the apps."
tags: [local-dev, ci, deployment]
---

# Documentation

## Development

### Prerequisites

- Node.js 24 or newer
- pnpm 11.26 or newer. It switches to the version in `packageManager` of the root `package.json` by itself, in CI and in
  the image builds too
- Docker, for the tests that start Postgres or nginx

### Getting started

Every `@radoslavirha/*` dependency comes from GitHub Packages, which needs a GitHub token with
`read:packages`. The `.npmrc` in the root names the registry only, so store the token in pnpm's global
config, once per machine. `read` keeps it out of the shell history:

```sh
read -rs NODE_AUTH_TOKEN    # paste the token, then Enter
pnpm config set //npm.pkg.github.com/:_authToken "$NODE_AUTH_TOKEN"
```

Then, in the root:

```sh
pnpm install
```

Start the API or the MCP server with `pnpm --filter ./<member> start`, the UI with `pnpm --filter ./<member> dev`. The first
two read `config/localhost.json`, which Git ignores: write it first, its keys are in the app's `CONFIGURATION.md`. The UI
reads `public/config.json`, which Git ignores too: copy `public/config.example.json` and put your hosts in.

### What CI checks

Turborepo decides it, by `turbo.jsonc` and the dependencies of the members. It finds a new member by itself, which only needs
scripts with the names `build`, `lint` and `test`.

- **A push to a branch** builds, lints and tests each member that the branch affects, in a job of its own. That is a member
  with a changed file, and every member that depends on it. A new version in the lock file counts for the members that
  use it. READMEs, changelogs, files for agents, `docs/` and `deploy.json` of a member do not count. Three jobs share the
  tests of `knowledge-base-api`, and one more joins their reports and checks the coverage.
- **A pull request** also builds the image of each affected app, without publishing it. A change of the `Dockerfile` builds
  all images and checks no member.
- **Everything** is checked and built when the change could affect any member: the `package.json` or `.npmrc` in the root,
  a new version of a package that the root depends on, such as `@radoslavirha/agent-skills`, `turbo.jsonc`, a setting in
  `pnpm-workspace.yaml`, the workflow `CI` and the actions it prepares and selects with.
- **CI passed** is the only required check. It is red when a job of `CI` is, and does not wait for the images.

A second push takes the results of what it did not touch from the cache. A result from there counts like a run. It does not
notice a container image that changed behind the same tag.

## Docker

### Local build

The build gets the registry credentials as a secret file. Put the token into `.env` in the root as
`NODE_AUTH_TOKEN=…`, then create the secret file from it once. Git ignores both:

```sh
set -a && . ./.env && set +a
printf '@radoslavirha:registry=https://npm.pkg.github.com/\n//npm.pkg.github.com/:_authToken=%s\n' "$NODE_AUTH_TOKEN" > .npmrc.docker
```

Every app is a stage in the single root `Dockerfile`, so builds run from the repo root and
pick the app with `--target`:

```sh
docker build -t {image}:{tag} --secret id=npmrc,src=.npmrc.docker --target {app} .
docker run {image}:{tag}
```

`{app}` is the stage name: the app's directory name, plus `knowledge-base-ui-config-validator`, which checks the UI's
configuration file and exits. The container stops at start without its configuration file, so mount one.

### Image rules

- API and MCP stages build `FROM runtime-base`, which is distroless: Node only, no shell, no package manager. Never `FROM base`, which has pnpm.
- `runtime-base` owns `USER 65532`, `WORKDIR /home/app` and `NODE_ENV=production`. App stages do not repeat them, and copy with `--chown=65532:65532`. A deployment that pins `runAsUser` names the same UID.
- `CMD` keeps the OpenTelemetry preload (`--import /home/app/dist/otel/instrument.js`). Without it traces and the logs' `trace_id` vanish silently. The entrypoint is already the node binary, so `CMD` holds node's arguments and does **not** repeat `node`.
- Build-only packages stay in `devDependencies`, since `pnpm deploy --prod` copies `dependencies` into the image.
- `dist/` carries no source maps and no compiled tests: `tsdown.config.ts` leaves specs and `src/test/` out of `entry`. It keeps `fixedExtension: false`, because tsdown writes `.mjs` by default and `CMD` names `.js` files.
- The npm token is only ever a build secret (`--mount=type=secret,id=npmrc`), never `ARG` or `ENV`: those stay readable in `docker history`.
- The UI stage builds `FROM nginx-base`, which sets port 8080 and `USER 101`: Kubernetes cannot verify `runAsNonRoot` against a user name. `dist/` holds no `config.json` (`copyPublicDir: false` in `vite.config.ts`), so a missing one fails loudly.
- The validator stage is named `<ui>-config-validator`: `docker-build-app.yaml` finds it by that name.
- To look into a running pod without a shell: `kubectl exec <pod> -- /nodejs/bin/node -e '…'`. The path is needed because `node` is not on `PATH`.

No job checks these rules, on purpose: a pull request only shows that the images build. After touching a rule, look into
the image yourself:

```sh
docker inspect <app>:check --format '{{.Config.User}}'    # 65532, UI 101
id=$(docker create <app>:check)
docker export "$id" | tar -t \
  | grep -E '^home/app/(dist/.*\.(map|spec\.js)$|node_modules/(\.pnpm/)?(typescript|tsdown|@oxc-node\+core|pnpm)[@/])'
docker rm "$id"
```

The `grep` must print nothing. A hit under `node_modules` is a build-only package among the `dependencies`, directly or
through another one: `pnpm why <package> --prod` in the app says which.
