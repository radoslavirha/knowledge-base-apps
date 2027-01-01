ARG BUILD_FROM=node:24-trixie-slim

# hadolint ignore=DL3006
FROM $BUILD_FROM AS base

LABEL maintainer="radoslav.irha@gmail.com"
ENV LANG=C.UTF-8
# It switches to the exact version in `packageManager` of package.json by itself.
RUN npm install -g pnpm@12

# Runtime base for the API images: the Node runtime and nothing else. Deliberately
# NOT built from `base`, which carries a global pnpm install that has no business in
# a running pod.
#
# Google distroless, NOT node:24-trixie-slim: no shell, no package manager, no libc
# tooling — 14 dpkg packages instead of 79 (measured, 2026-12-23). Everything the app
# needs at runtime is the node binary, glibc and libssl, and that is all this carries.
#
# Three things about this base are load-bearing:
#
#  1. ENTRYPOINT is already ["/nodejs/bin/node"], so CMD carries *arguments to node*,
#     not a command line. The `node` word is dropped from every CMD below; the
#     `--import .../instrument.js` preload has to survive that move or traces and
#     every trace_id in the logs silently stop.
#  2. USER is 65532 (nonroot), not 1000. It is numeric, which is what Kubernetes
#     needs to verify runAsNonRoot — the kubelet does not read the image's
#     /etc/passwd, so a named user fails closed with CreateContainerConfigError.
#     A deployment that pins runAsUser has to name the same UID.
#  3. `node` is not on PATH (it lives at /nodejs/bin/node) and there is no shell, so
#     `kubectl exec -- node -e ...` must be spelled `-- /nodejs/bin/node -e ...`.
#
# The image already ships /etc/ssl/certs/ca-certificates.crt and sets SSL_CERT_FILE,
# so outbound HTTPS (GitHub) works without adding a ca-certificates layer.
FROM gcr.io/distroless/nodejs24-debian13:nonroot AS runtime-base

LABEL maintainer="radoslav.irha@gmail.com"
ENV LANG=C.UTF-8 \
    NODE_ENV=production
# The app stages repeat none of these: that is how they would drift apart.
WORKDIR /home/app
USER 65532

FROM base AS deps

WORKDIR /usr/src/app
COPY . .
# The npm token is only ever a build secret: an ARG or ENV stays readable in `docker history`.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    pnpm install --frozen-lockfile

# ─── knowledge-base-api ────────────────────────────────────────────────────────────
FROM deps AS build-knowledge-base-api

# `pnpm deploy --prod` copies `dependencies` into the image, so a package that only the build needs
# belongs in `devDependencies`.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    pnpm --filter=knowledge-base-api run build && \
    pnpm deploy --filter=knowledge-base-api --prod /prod/knowledge-base-api

FROM runtime-base AS knowledge-base-api

COPY --from=build-knowledge-base-api --chown=65532:65532 /prod/knowledge-base-api /home/app
# No `node` here: the distroless ENTRYPOINT is the node binary, CMD is its argv.
CMD ["--import", "/home/app/dist/otel/instrument.js", "dist/index.js"]

# ─── knowledge-base-mcp ────────────────────────────────────────────────────────────
FROM deps AS build-knowledge-base-mcp

RUN --mount=type=secret,id=npmrc,target=/root/.npmrc \
    pnpm --filter=knowledge-base-mcp run build && \
    pnpm deploy --filter=knowledge-base-mcp --prod /prod/knowledge-base-mcp

FROM runtime-base AS knowledge-base-mcp

COPY --from=build-knowledge-base-mcp --chown=65532:65532 /prod/knowledge-base-mcp /home/app
# No `node` here: the distroless ENTRYPOINT is the node binary, CMD is its argv.
CMD ["--import", "/home/app/dist/otel/instrument.js", "dist/index.js"]

# ─── nginx-base ────────────────────────────────────────────────────────────────
# Runtime base for the UI image: the official nginx image, set up to run as UID 101 on
# port 8080 (a non-root process cannot bind a port below 1024). Entrypoint, the
# /docker-entrypoint.d pipeline, CMD and STOPSIGNAL SIGQUIT are inherited on purpose:
# SIGQUIT makes nginx finish in-flight requests, and the stock entrypoint keeps nginx as PID 1.
FROM nginx:1.31-alpine AS nginx-base

# Pinned per hadolint DL3018. Alpine keeps only the current revision of a
# package, so this pin rots the moment upstream bumps it: 1.8.1-r0 vanished and
# every image build failed with "unable to select packages". A renovate custom
# regex manager proposes bumps against the `apk` datasource, so this should
# arrive as a PR rather than as a red build — but the Alpine branch it queries
# (v3.24, this base image's) is hand-maintained in renovate.json. If the nginx image
# moves to a newer Alpine, that manager keeps offering valid v3.24 versions
# instead of erroring, and this pin silently stops tracking.
RUN apk add --no-cache jq=1.8.2-r0

# What nginx needs to run without root: no `user` directive, a pid file and temp paths in
# /tmp, and a conf.d the entrypoint can render the templates into. If a newer nginx.conf
# no longer matches the pid or `http {` edit, nginx refuses to start.
RUN sed -i \
        -e '/^user /d' \
        -e 's,^pid .*,pid /tmp/nginx.pid;,' \
        -e '/^http {/a \    client_body_temp_path /tmp/client_temp;\n    proxy_temp_path /tmp/proxy_temp;\n    fastcgi_temp_path /tmp/fastcgi_temp;\n    uwsgi_temp_path /tmp/uwsgi_temp;\n    scgi_temp_path /tmp/scgi_temp;' \
        /etc/nginx/nginx.conf && \
    chown -R 101:101 /etc/nginx/conf.d

# @radoslavirha/nginx-runtime, out of the stage that installed it: .dockerignore keeps node_modules
# out of the build context.
COPY --from=deps /usr/src/app/ui/knowledge-base-ui/node_modules/@radoslavirha/nginx-runtime/conf.d/ /etc/nginx/snippets/
# 10-normalize-base-path.envsh strips a trailing slash from NGINX_BASE_PATH, so "/" means root. In an
# image without a base path it does nothing.
COPY --from=deps --chmod=755 /usr/src/app/ui/knowledge-base-ui/node_modules/@radoslavirha/nginx-runtime/docker-entrypoint.d/ /docker-entrypoint.d/

# Numeric, because Kubernetes verifies runAsNonRoot against the image's configured user and
# cannot resolve a username — a named user fails closed with CreateContainerConfigError.
USER 101
EXPOSE 8080

# ─── knowledge-base-ui ─────────────────────────────────────────────────────────
FROM deps AS build-knowledge-base-ui

RUN pnpm --filter=knowledge-base-ui run build

FROM nginx-base AS knowledge-base-ui

# dist/ carries no config.json: vite.config.ts sets build.copyPublicDir false so
# the development config never enters the image. A ConfigMap that fails to mount
# is therefore a hard failure, not a pod quietly serving localhost defaults.
COPY --from=build-knowledge-base-ui /usr/src/app/ui/knowledge-base-ui/dist /usr/share/nginx/html
# Template is processed at container start by the nginx image's built-in
# envsubst entrypoint. Set NGINX_BASE_PATH env var in the deployment
# (e.g. /knowledge-base or /) to configure the sub-path at runtime.
COPY ui/knowledge-base-ui/nginx.conf.template /etc/nginx/templates/default.conf.template
ENV NGINX_BASE_PATH=/

# ─── knowledge-base-ui-config-validator ────────────────────────────────────────
FROM deps AS build-knowledge-base-ui-validator

RUN pnpm --filter=knowledge-base-ui run build:validator

FROM node:24-alpine AS knowledge-base-ui-config-validator

COPY --from=build-knowledge-base-ui-validator \
     /usr/src/app/ui/knowledge-base-ui/dist-validator/validate-config.js /app/validate-config.js
# Reads one file and exits — nothing here needs root.
#
# Numeric UID, NOT `node`. Kubernetes verifies runAsNonRoot against the image's
# configured user, and cannot map a username to a UID — that mapping lives in
# the image's /etc/passwd, which the kubelet does not read. With `USER node` it
# fails closed: CreateContainerConfigError "container has runAsNonRoot and image
# has non-numeric user (node), cannot verify user is non-root", and the pod never
# leaves Init. 1000 is the node user in node:*-alpine.
USER 1000
ENTRYPOINT ["node", "/app/validate-config.js"]
# Local-run convenience only. In-cluster the chart supplies the path as an arg,
# derived from templates.<name>.file — never hardcode a filename here.
CMD ["/config/config.json"]
