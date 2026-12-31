---
type: component
component: knowledge-base-actions
description: "The GitHub workflow that a knowledge base calls to mirror the docs of other repositories and to write its roadmap: triggers, settings and what each feature does."
tags: [knowledge-base, github, git]
---

# knowledge-base-actions

One GitHub workflow for knowledge bases of markdown documents. A knowledge base calls it, and the blocks of its
`kb.yaml` say what it does:

| Feature | Switched on by | What it does |
| --- | --- | --- |
| [Mirror](#mirror) | `mirror.sources` | Copies the docs of other repositories and rewrites their relative links |
| [Roadmap](#roadmap) | `roadmap` | Writes a page with what can start, what waits for what, and what waits for something outside |

A feature without its block is off. A block without a required setting fails the run and names the setting.

[`example/`](example/) is a small knowledge base with both blocks, and [`example/docs/roadmap.md`](example/docs/roadmap.md)
is its roadmap.

## Usage

Add one workflow to the knowledge base's repository. GitHub reads triggers, permissions and secrets only from there:

```yaml
name: Knowledge base

on:
  # Roadmap: the documents or the settings changed.
  push:
    branches: [main]
    paths: ['docs/**', kb.yaml]
  # Mirror: a source repository says that its docs changed, and a nightly run for a message that got lost.
  repository_dispatch:
    types: [source-updated]
  schedule:
    - cron: '0 3 * * *'
  # Everything that is on, by hand.
  workflow_dispatch:
    inputs:
      repos:
        description: Sources to mirror, separated by spaces (empty = all)
        default: ''

permissions:
  contents: write
  packages: read

jobs:
  knowledge-base:
    uses: radoslavirha/knowledge-base-apps/.github/workflows/knowledge-base.yaml@v1
```

The event decides which of the features that are on run:

| Event | Mirror | Roadmap |
| --- | --- | --- |
| `repository_dispatch` of type `source-updated` | the source in `client_payload.repo`, all without it | |
| `schedule` | all sources | |
| `push`, `workflow_run` | | yes |
| `workflow_dispatch` | the sources in the input `repos`, all when it is empty | yes |

Leave out the triggers of a feature you do not use. The workflow commits to the branch it runs on, and only when a file
changed.

A push made with a workflow's own token starts no workflow. That keeps this one from starting itself, but another workflow
that changes documents with that token does not start it either: add a `workflow_run` trigger for it.

| Input or secret | Description |
| --- | --- |
| input `reader-client-id` | Client ID of the GitHub App that reads [private sources](#private-sources) |
| secret `reader-private-key` | Private key of that App |
| secret `packages-token` | See [Packages access](#packages-access) |

All of them are optional.

## Mirror

```yaml
mirror:
  root: mirror/
  sources:
    - repo: first-app
      paths: [README.md, ':(glob)docs/**/*.md']
    - repo: second-app
      private: true
      paths: [README.md]
```

| Setting | Description |
| --- | --- |
| `root` | Folder of the copies, from the repository root |
| `sources[].repo` | Name of a repository under the same owner as the knowledge base |
| `sources[].paths` | Git pathspecs of the docs, at least one |
| `sources[].private` | `true` when reading the repository needs the App's token. Optional |

The folder `<root>/<repo>` is **deleted and written again on every run**:

- the tracked files matching `paths`, at the same relative paths; symlinks are skipped;
- `.source`: the repository name, the mirrored commit and its URL;
- `_history.md`: every non-merge commit that touched `paths`, newest first;
- `repos: [<repo>]` in the frontmatter of every `.md` file, unless the file already sets `repos`.

Each source is one commit. A source that fails does not stop the others.

Relative links (inline links and definitions) in the copied `.md` files are resolved in the source repository, where a
leading `/` is its root:

| Target | Result |
| --- | --- |
| Mirrored file | kept |
| Folder with a mirrored `README.md` (any case) | link to that README |
| Tracked in the source repository, not mirrored | the `blob` or `tree` web page on its default branch |
| Missing in the source repository, or outside it | kept |
| External URL, `kb:`, `#anchor` | kept |

Images and HTML are left as written.

### Private sources

Install a GitHub App with *Contents: read* on the private sources and pass its identity:

```yaml
    with:
      reader-client-id: ${{ vars.READER_APP_CLIENT_ID }}
    secrets:
      reader-private-key: ${{ secrets.READER_APP_PRIVATE_KEY }}
```

Each run gets a token for the one repository it copies.

## Roadmap

Each document says in its frontmatter what it waits for. The page is generated from that, so nobody maintains it. The
block names the frontmatter keys and the stages, as in [`example/kb.yaml`](example/kb.yaml):

| Setting | Description |
| --- | --- |
| `output` | The page, from the repository root |
| `frontmatter` | Frontmatter of the page. Optional |
| `waitsFor` | Key that holds the path of a document this one waits for, or a list of paths. An empty list is allowed |
| `startWhen` | Key that holds a condition outside the knowledge base, as text |
| `stage.key` | Key that holds the stage of a document |
| `stage.running` | Stages in which work is going on |
| `stage.finished` | Stages after which whatever waits for the document can start |
| `stage.closed` | Stages after which nothing more happens in the document although its work is not done |

The content folder is `content.dir` of `.ok/config.yml`, else `contentRoot` of `kb.yaml`.

A path is relative to the document it stands in, or starts at the content folder with a leading `/`. A path to anything
but a `.md` file in the content folder, a URL included, counts as a document that does not exist. Write what lies
outside as a condition.

A document with either key is on the page, and so is every document it waits for. The first rule that fits decides
where:

| List | When |
| --- | --- |
| not on the page | Its own stage is finished or closed |
| Running | Its stage is running |
| Fix | It names a document that does not exist, or one whose stage is closed |
| Waiting | A document it waits for is not finished |
| Check | It has a condition. The workflow does not check it, somebody has to look it up |
| Ready | None of the above |

- What is under Fix also becomes a warning on the run. The run does not fail.
- A document whose frontmatter does not parse is skipped with a warning.
- Two documents that wait for each other are both under Waiting. The diagram shows the loop.
- The same documents give the same page.

## Packages access

The workflow installs `@radoslavirha/knowledge-base-links` from GitHub Packages, which needs a token even for a public
package. It uses the `github.token` of the run, so the permission `packages: read` is required.

Whether the `github.token` of a repository under another owner can install the package is not verified. If the install
fails with `401` or `403`, pass a personal access token with `read:packages`:

```yaml
    secrets:
      packages-token: ${{ secrets.PACKAGES_TOKEN }}
```

## Development

The code of a feature only reads settings and writes files. Checkouts, tokens and commits belong to the
[shared workflow](../../.github/workflows/knowledge-base.yaml). The actions `run` and `commit` are its steps, not meant to
be called from outside.

CI also runs both features on `example/`, compares the roadmap with the committed one, and calls the shared workflow. Write
the roadmap again after a change to it, from this folder:

```bash
INPUT_COMMAND=roadmap INPUT_PATH=example node src/index.ts
```

A release is a changeset for `knowledge-base-actions`. It builds no image: after the owner's approval the major tag, such as
`v1`, moves to the released commit, and every knowledge base that calls `@v1` gets it with its next run. An older release
that is approved after a newer one leaves the tag alone. What makes a caller change its workflow or its `kb.yaml` is a major
version, which leaves `v1` where it is.
