> An example to copy: [Building a knowledge base](https://github.com/radoslavirha/knowledge-base-apps/blob/main/apis/knowledge-base-api/docs/building-a-knowledge-base.md) explains it. Remove this line in your own.

# Handbook

What a small web shop decided, which rules it follows and what it plans to build.

| Folder | Holds | `type` |
| --- | --- | --- |
| `content/decisions/` | A choice, with what was rejected and why | `decision` |
| `content/rules/` | What always holds. Changed in place when it changes | `rule` |
| `content/plans/` | Work that is agreed or done | `plan` |
| `content/ideas/` | Work that nobody agreed to yet | `idea` |
| `content/drafts/` | Unfinished text. Not indexed, so search does not find it | any |
| `mirror/` | Copies of the docs of other repositories. Never edited: the next run of the workflow writes them again | |

`content/roadmap.md` is generated from the plans and ideas. Never edit it.

## Files

- One subject per file, named in lowercase with hyphens: `orders-ship-in-one-box.md`.
- One `#` heading that states the decision or the rule, or names the work.
- Search before you write: a document on the same subject is changed, not doubled.

## Frontmatter

A decision or a rule:

```yaml
type: decision
date: 2026-11-04                       # when it was decided
dependsOn: ["[[rules/order-limit]]"]   # check this document when those change. Optional
```

A plan or an idea:

```yaml
type: plan
phase: agreed                          # open, agreed, building, shipped or rejected
after: [accounts.md]                   # starts after these are shipped. Optional
condition: the new runtime is released # something outside that has to happen first. Optional
```

The rules for both are in `.ok/schemas/`. A write that breaks them is refused.
