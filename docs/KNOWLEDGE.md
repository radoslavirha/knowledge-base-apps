---
type: reference
description: "Who talks to whom: a diagram of the three apps, their callers and their external systems, and a table of what each app depends on."
tags: [knowledge-base, auth, observability, authentik, postgres, ollama, github, openknowledge]
---

# Who talks to whom

How the apps of this repository connect to each other, to their callers and to external systems; what one app does and
how to call it is in its README, listed in the [root README](../README.md).

```mermaid
graph LR
    MCPClient["MCP client"]
    Person["Person in a browser"]

    KBUI["knowledge-base-ui"]

    subgraph Backends
        KBM["knowledge-base-mcp"]
        KBA["knowledge-base-api"]
    end

    Person --> KBUI
    MCPClient -->|"MCP, one path per knowledge base"| KBM
    KBM -->|"/search, /documents, /documents/{list,links,graph,impact}, /conventions, /skills"| KBA
    KBUI -->|"/knowledge-bases, /documents, /documents/{facets,graph}"| KBA
    KBUI -.->|"links"| Open["OpenKnowledge, GitHub"]
    KBA --> PG[("Postgres with pgvector")]
    KBA -->|"embeddings"| Ollama["Ollama"]
    KBA -->|"read, commit"| GitHub["GitHub API"]

    IdP["Identity provider"]
    MCPClient -->|"sign-in"| IdP
    KBUI -->|"sign-in"| IdP
    KBM -->|"own token"| IdP
    Backends -->|"signing keys"| IdP
    Backends -->|"traces, metrics"| OTLP["OTLP collector"]
```

`knowledge-base-mcp` never passes a caller's token on: it calls the API with its own, and names the person on a write.

## External dependencies

| App | System | Protocol | Purpose |
|-----|--------|----------|---------|
| `knowledge-base-api`, `knowledge-base-mcp` | Identity provider | HTTPS | Keys to verify tokens |
| `knowledge-base-api`, `knowledge-base-mcp` | OTLP collector | OTLP over HTTP | Traces and metrics, where enabled. Logs go to stdout |
| `knowledge-base-api` | Postgres with pgvector | TCP | Index, search, migrations, indexing lock |
| `knowledge-base-api` | Ollama | HTTP | Embeds chunks and questions |
| `knowledge-base-api` | GitHub API | HTTPS | Reads each knowledge base, commits writes |
| `knowledge-base-mcp` | `knowledge-base-api` | HTTP | Every tool and skill |
| `knowledge-base-mcp` | Identity provider | HTTPS | Its own token for the API |
| `knowledge-base-ui` | `knowledge-base-api` | HTTP | Graph, facets, document preview |
| `knowledge-base-ui` | Identity provider | HTTPS | Sign-in |
| `knowledge-base-ui` | OpenKnowledge, GitHub | `openknowledge://` and HTTPS links | Opens a document |
