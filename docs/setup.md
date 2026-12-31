---
type: guide
description: "How to run the knowledge base apps yourself on any platform that runs containers, from an empty database to the first search."
tags: [knowledge-base, deployment, auth, postgres, ollama, github, mcp]
---

# Setting it up

From nothing to a first search. The guide says what each app needs and which values have to match. How you start a
container, store a secret or route a host name depends on your platform and is left out. To work on the code instead, see
[Development](README.md#development).

## What you need

| Part | For |
|---|---|
| Postgres with the [pgvector](https://github.com/pgvector/pgvector) extension | Index and search |
| [Ollama](https://ollama.com) | Search by meaning. Optional: without a model, search matches words only |
| A GitHub repository for each knowledge base | The notes |
| An OpenID Connect identity provider | Sign-in, and the roles of people and apps |
| A reverse proxy with TLS | The public addresses |

The API and the MCP server are always needed for assistants, the web page is optional. Every app is an image,
`ghcr.io/radoslavirha/<app>`, tagged with its version. The images are built for `linux/amd64` only; for another platform,
[build them yourself](README.md#local-build).

```mermaid
flowchart LR
    R["1. Knowledge base repository"] --> G["2. GitHub access"] --> D["3. Postgres and Ollama"]
    D --> I["4. Identity provider"] --> A["5. API"] --> X["6. First index"]
    X --> M["7. MCP server"]
    X --> U["8. Web page"]
```

The examples use one knowledge base, `handbook`, and these addresses:

| Address | Serves |
|---|---|
| `https://login.example.com` | The identity provider |
| `https://kb-mcp.example.com` | `knowledge-base-mcp` |
| `https://kb.example.com` | `knowledge-base-ui`, and `knowledge-base-api` under `/api` |

## 1. The knowledge base repository

Copy [`examples/handbook/`](../examples/handbook/), hidden files included, into a new repository, and put your own documents
in place of its content. Under `mirror` in its `kb.yaml`, name repositories of your own or remove the block.

Only `kb.yaml` and a content folder are required. What each part does:
[Building a knowledge base](../apis/knowledge-base-api/docs/building-a-knowledge-base.md).

## 2. GitHub access

The API reads the repository and commits to it as a GitHub App, or with a token where no App can be installed. Both, and the
rights they need: [Adding a git knowledge base](../apis/knowledge-base-api/README.md#adding-a-git-knowledge-base), step 1.

## 3. Postgres and Ollama

Create a role and a database that it owns. Then add the extension as a database administrator, because the API's own role
may not create it:

```sql
CREATE ROLE knowledge_base LOGIN PASSWORD '<password>';
CREATE DATABASE knowledge_base OWNER knowledge_base;
\connect knowledge_base
CREATE EXTENSION vector;
```

Without the extension the first migration fails with `type "vector" does not exist`. The API creates its tables itself.

The database holds only what the API derives from the repositories. A lost one is replaced by an empty one and a new
[first index](#6-first-index).

For search by meaning, load the embedding model into Ollama:

```sh
ollama pull embeddinggemma:300m
```

## 4. The identity provider

**Roles:** three for each knowledge base, for example `knowledge-base-handbook.reader`, `.editor` and `.admin`. The names are
yours. The configuration maps them to the levels `READER`, `EDITOR` and `ADMIN`, and no level includes another: an editor
needs the reader role too, or both roles under `READER`.

**Client registrations:** one for each way in.

| Registration | Kind | `aud` of its tokens | Roles in its tokens |
|---|---|---|---|
| Web page | Public client, authorization code with PKCE. Redirect address `https://kb.example.com/callback` | The API's, here `knowledge-base-api` | The person's |
| MCP clients | Public client, authorization code with PKCE. Redirect addresses of the assistants you use | One per knowledge base, here `knowledge-base-handbook` | The person's |
| MCP server | Confidential client, `client_credentials` | The API's | Reader and editor of every knowledge base it serves |

What a token has to look like:

- **The roles are in the claim `roles`.** The API can read another one (`rolesClaim`), the MCP server cannot.
- **The scopes `openid profile email roles`** are what the apps ask for, so the provider has to accept them.
- **`iss` is compared as text.** A missing slash at the end is another issuer.

**The API knows a service by its issuer.** `subjectKind` belongs to an entry of `trustedIssuers`, and an issuer may have only
one entry. When your provider gives each client an issuer of its own, add one entry per client and mark the MCP server's as
`service`. When all clients share one issuer, add a single entry with `subjectKind: service`, since without it every write
through the MCP server is refused. The price: whoever holds the editor role and calls the API directly can then put any
name on a commit.

## 5. The API

The API reads `/home/app/config/production.json`. Mount it there:

```json
{
  "server": { "httpPort": 4003 },
  "database": {
    "host": "postgres.example.com",
    "port": 5432,
    "database": "knowledge_base",
    "user": "knowledge_base"
  },
  "github": {
    "clientId": "<client id of the GitHub App>",
    "privateKey": { "source": "file", "path": "/secrets/github-app.pem" }
  },
  "embeddings": {
    "models": [
      {
        "name": "embeddinggemma:300m",
        "dimensions": 768,
        "documentTemplate": "title: {title} | text: {text}",
        "queryTemplate": "task: search result | query: {query}"
      }
    ]
  },
  "externalApis": {
    "OLLAMA": { "baseURL": "http://ollama.example.com:11434" },
    "OLLAMA_SEARCH": { "baseURL": "http://ollama.example.com:11434" }
  },
  "knowledgeBases": [
    {
      "id": "handbook",
      "source": "GIT",
      "models": ["embeddinggemma:300m"],
      "roles": {
        "READER": "knowledge-base-handbook.reader",
        "EDITOR": "knowledge-base-handbook.editor",
        "ADMIN": "knowledge-base-handbook.admin"
      },
      "git": { "repository": "<owner>/handbook" }
    }
  ],
  "auth": {
    "IDP": {
      "type": "bearer-jwt",
      "trustedIssuers": [
        {
          "name": "web-page",
          "issuer": "https://login.example.com/web-page/",
          "audience": "knowledge-base-api",
          "key": { "source": "jwks", "uri": "https://login.example.com/web-page/jwks/" }
        },
        {
          "name": "mcp-server",
          "issuer": "https://login.example.com/mcp-server/",
          "audience": "knowledge-base-api",
          "subjectKind": "service",
          "key": { "source": "jwks", "uri": "https://login.example.com/mcp-server/jwks/" }
        }
      ]
    }
  }
}
```

- **The database password** comes from the environment variable `KNOWLEDGE_BASE_DATABASE_PASSWORD`. The other connection
  settings [have one too](../apis/knowledge-base-api/config/custom-environment-variables.json).
- **Without Ollama,** leave out `embeddings` and the knowledge base's `models`. `externalApis` stays required, but is not
  called.
- **Every other setting:** [CONFIGURATION.md](../apis/knowledge-base-api/CONFIGURATION.md).

At start the API applies its migrations. To run them as a step of their own before a new version starts, set
`migrations.mode` to `VERIFY` and use the image's [command](../apis/knowledge-base-api/README.md#commands).

The API is up when `GET /health/ready` answers `200`. That says nothing about GitHub or Ollama: `GET /status` does, after the
next step.

## 6. First index

A new knowledge base is not indexed on its own, because the first run can keep Ollama busy for a long time. Start it with the
token of a person who holds the admin and the reader role, from a client whose issuer the API trusts:

```sh
curl -X POST -H "Authorization: Bearer $TOKEN" "https://kb.example.com/api/reindex?kb=handbook&full=true"
curl -H "Authorization: Bearer $TOKEN" "https://kb.example.com/api/status?kb=handbook"
```

`/status` shows the last run with its error, and how many passages still wait for the model. After this run, changes in the
repository are picked up every few minutes.

`503` with `kb.yaml could not be read from its source` means that the API cannot reach the repository, or that the file is
not on the branch.

## 7. The MCP server

It reads `/home/app/config/production.json` as well. The file holds the client secret, so store the whole file as a secret:

```json
{
  "server": { "httpPort": 4004 },
  "publicURL": "https://kb-mcp.example.com",
  "mcpServers": [
    {
      "path": "/handbook",
      "kb": "handbook",
      "name": "handbook-knowledge-base",
      "title": "Handbook",
      "description": "Knowledge base of the team: how we work, and why.",
      "auth": {
        "issuer": "https://login.example.com/mcp-clients/",
        "audience": "knowledge-base-handbook",
        "key": { "source": "jwks", "uri": "https://login.example.com/mcp-clients/jwks/" },
        "roles": {
          "READER": "knowledge-base-handbook.reader",
          "EDITOR": "knowledge-base-handbook.editor"
        }
      }
    }
  ],
  "externalApis": {
    "KNOWLEDGE_BASE_API": {
      "baseURL": "https://kb.example.com/api",
      "auth": {
        "strategy": "token-exchange",
        "request": {
          "url": "https://login.example.com/token",
          "headers": [{ "name": "Content-Type", "value": "application/x-www-form-urlencoded" }],
          "body": {
            "grant_type": "client_credentials",
            "client_id": "<client id of the MCP server>",
            "client_secret": "<its secret>",
            "scope": "openid profile email roles"
          }
        },
        "tokenExtractor": "access_token",
        "transport": {
          "headers": [{ "name": "Authorization", "credential": "value", "prefix": "Bearer " }]
        }
      }
    }
  }
}
```

- **`publicURL`** is the address clients use. They compare it with the one they called, so it has to be exact.
- **`kb`** is the `id` from the API's configuration, not the one in `kb.yaml`.
- **Give the server a host name of its own.** Under a path such as `/kb`, the proxy has to strip the prefix and also pass
  `/.well-known/oauth-protected-resource/kb/…` on without it, because clients look for the sign-in data at the root of the
  host.
- **Every other setting:** [CONFIGURATION.md](../mcp/knowledge-base-mcp/CONFIGURATION.md).

Connect an assistant to `https://kb-mcp.example.com/handbook`, with the client id of the *MCP clients* registration. For
Claude Code the command is in the [README](../mcp/knowledge-base-mcp/README.md#sign-in). An assistant that runs on its
vendor's servers, such as one on the web or a phone, can connect only when the address is reachable from the internet.

## 8. The web page

Mount its `config.json` at `/usr/share/nginx/html/config.json`. The required keys are in the
[minimal example](../ui/knowledge-base-ui/CONFIGURATION.md#minimal-example). The container listens on port 8080.

- **`scope`** needs at least `openid profile roles`.
- **Serve the API from the same host as the page,** here `apiBaseURL` `https://kb.example.com/api`, with the proxy removing
  `/api`. The API sends no CORS headers, so on another host the proxy has to add them.
- **Under a path** such as `/knowledge-base`, set the environment variable `NGINX_BASE_PATH` and `basePath` in `config.json`
  to it.
- **Check the file before you use it:** the image `knowledge-base-ui-config-validator` reads it from
  `/config/config.json` and ends with an error when it is wrong.

## Another knowledge base

Configuration only: roles and an audience at the identity provider, an entry in the API's `knowledgeBases`, a
[first index](#6-first-index), and an entry in the MCP server's `mcpServers`.
