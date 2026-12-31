---
type: guide
description: "What the knowledge base apps do together, in plain words: how notes are read and written, when to use an editor or an assistant, and how sign-in and roles work."
tags: [knowledge-base, mcp, auth, openknowledge]
---

# Knowledge bases in plain words

A **knowledge base** is a folder of markdown notes in a git repository of its own. There can be any number: one per team,
topic or product. An AI assistant can search them, read them and, if allowed, write new notes. People can edit the same
notes by hand.

Three apps make that work. How they connect is drawn in [Who talks to whom](KNOWLEDGE.md#who-talks-to-whom).

- **The API** is the engine. It reads every knowledge base, builds a search index, answers searches and saves new notes to
  the repository.
- **The MCP server** is the door for AI assistants. Each knowledge base has its own address there, which any MCP client
  can connect to.
- **The web page** shows how the notes of all knowledge bases link to each other.

## What happens when

- **An assistant asks a question.** The API looks for matching meaning, or for matching words where that is not possible,
  and returns the best passages. The assistant reads the whole note when it needs more.
- **An assistant writes a note.** It first reads the knowledge base's own rules: what goes where, and what each note must
  carry. The API checks the note against them and saves it as one commit, which names the person the assistant acted for.
  The note can be searched within seconds. Whether the assistant shows it to you first is up to your own instructions to
  it. Before it deletes a note, it is told to ask you.
- **A person edits by hand.** They change notes in a clone and push. The API picks the change up on its next pass, every
  few minutes.
- **Docs of code repositories, if wanted.** A knowledge base can hold a read-only copy of other repositories' docs, so that
  an assistant knows the architecture without access to the code. See
  [Mirror](../apis/knowledge-base-api/docs/building-a-knowledge-base.md#mirror-optional).

## An editor or an assistant

Both ways end as commits in the same repository, so choose by the task. [OpenKnowledge](https://openknowledge.ai) is an
editor for a clone of one knowledge base on your computer. Any other editor works too.

```mermaid
flowchart LR
    P["You"] -->|"edit a clone, then push"| OK["OpenKnowledge or any editor"]
    P -->|"ask, read, save from anywhere"| AI["Assistant over MCP"]
    OK --> R[("Knowledge base repository")]
    AI --> S["MCP server and API: every knowledge base you have a role in"]
    S --> R
```

| You want to | Use |
|---|---|
| Write or tidy notes yourself | An editor |
| Move, rename or rework many notes at once | An editor: you check the whole change before you push |
| Ask a question, or save a decision while you work with an assistant | An assistant. No clone and no git needed, only a role |
| See how the notes of several knowledge bases link to each other | The web page |

**The rules are enforced only through the API.** It refuses a note that breaks them. A push is taken as it is, and the
problem is only logged, so check the note before you push.

## Sign-in and roles

Any OpenID Connect identity provider can be used. It holds three roles for each knowledge base:

| Role | May |
|---|---|
| reader | search and read |
| editor | write and delete notes |
| admin | rebuild the search index |

People get roles per knowledge base: reader in one, editor in another, nothing in a third.

```mermaid
sequenceDiagram
    participant U as Person with an assistant
    participant M as MCP server
    participant L as Identity provider
    participant A as API
    U->>M: connect to a knowledge base's address
    M-->>U: please sign in, and where
    U->>L: sign in
    L-->>U: token with your roles, for this knowledge base only
    U->>M: use a tool, with the token
    M->>M: check the token and the role
    M->>A: the same request, with the server's own token and your name
    A->>A: check the server's role
    A-->>M: result
    M-->>U: result
```

- **Your token stops at the MCP server.** The server calls the API with a token of its own and names you, so the commit
  shows who asked for it.
- **Two checks.** The MCP server checks that you hold the role, the API that the MCP server holds it. Without the role at
  the identity provider, access ends when the current token expires.
- **Rebuilding the index** is done on the API directly, never through an assistant.

## Next steps

- [Setting it up](setup.md): run the apps yourself
- [Building a knowledge base](../apis/knowledge-base-api/docs/building-a-knowledge-base.md): what goes into the repository
