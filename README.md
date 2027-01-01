---
type: repository
description: "Indexes markdown knowledge bases kept in git and serves them over REST, over MCP and as a graph in the browser. A shared GitHub workflow mirrors docs into them and writes their roadmap."
tags: [knowledge-base, tsed, mcp, ui]
---

# Knowledge base apps

Search, read and write markdown knowledge bases that are kept in git repositories: over REST, from an MCP client, or as a
graph in the browser. One deployment serves any number of knowledge bases.

- [Overview](docs/overview.md): what the apps do together, in plain words
- [Setting it up](docs/setup.md): run the apps yourself
- [Who talks to whom](docs/KNOWLEDGE.md): diagram and external systems
- [Building a knowledge base](apis/knowledge-base-api/docs/building-a-knowledge-base.md): what a repository needs to be indexed
- [Example](examples/handbook/): a complete knowledge base to copy
- [Shared workflow](actions/knowledge-base-actions/README.md): mirrors the docs of other repositories and writes a roadmap
- [Development](docs/README.md): install, run, build an image
- [Contributing](.github/CONTRIBUTING.md)

## Apps

| Name | What it does |
|------|--------------|
| [knowledge-base-api](apis/knowledge-base-api/README.md) | Indexes, searches and writes the knowledge bases |
| [knowledge-base-mcp](mcp/knowledge-base-mcp/README.md) | The same knowledge bases for MCP clients |
| [knowledge-base-ui](ui/knowledge-base-ui/README.md) | Graph of the links between their documents |

The packages they share with other apps live in [toolkit-hub](https://github.com/radoslavirha/toolkit-hub) and come from
GitHub Packages.
