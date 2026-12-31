---
type: guide
description: "How to set the repository up on a local computer and build the Docker images of its apps."
tags: [local-dev, deployment]
---

# Documentation

## Development

### Prerequisites

- Node.js 24 or newer
- pnpm 11.26 or newer. CI and the `Dockerfile` install 11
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

Nothing checks this in CI on purpose: one Dockerfile does not justify a build step that can fail for its own reasons on every
pull request. After touching a rule, look into the image yourself:

```sh
docker inspect <app>:check --format '{{.Config.User}}'    # 65532, UI 101
id=$(docker create <app>:check)
docker export "$id" | tar -t \
  | grep -E '^home/app/(dist/.*\.(map|spec\.js)$|node_modules/(\.pnpm/)?(typescript|tsdown|@oxc-node\+core|pnpm)[@/])'
docker rm "$id"
```

The `grep` must print nothing. A hit under `node_modules` is a build-only package among the `dependencies`, directly or
through another one: `pnpm why <package> --prod` in the app says which.
