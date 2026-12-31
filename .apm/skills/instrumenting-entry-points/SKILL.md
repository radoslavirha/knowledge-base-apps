---
name: instrumenting-entry-points
description: What this repository adds to `using-otel` when an app starts work by itself - where the names go and which jobs to copy. Use when adding a background job, a poller, a timer, a listener, a command or a Ts.ED `$onInit` task to an app here, when a request starts work that outlives it, or when spans show up in Tempo without a parent or log lines have no `trace_id`.
---

# Instrument an entry point

**Load the `using-otel` skill first.** It says which wrapper an entry point needs, when a job gets metrics, how to sample a
loop and how to test it. This skill holds only what is special in this repository.

## What to copy

| For | Copy |
| --- | --- |
| A loop with a lock between pods, which records the runs it skipped | `IndexingLoopService` in `apis/knowledge-base-api` |
| A command that runs once and ends | `MigrateCommand` in `apis/knowledge-base-api` |

- **Every name goes into the app's `src/otel/telemetry.ts`:** span names, attribute keys and `job.name` values.
- **An app's own attributes start with its prefix,** such as `knowledge_base.*`.
- **Work that a request starts and that outlives it leaves the request's async context,** as in
  `IndexingLoopService.trigger`. Started inside it, the run and every run it schedules would log as the caller who asked.
