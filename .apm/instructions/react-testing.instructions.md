---
description: "React + Vitest testing conventions of the UI. Use when writing or reviewing tests for components, pages, hooks, the API client, and runtime config in ui/**."
applyTo: "ui/**/*.spec.{ts,tsx}"
---

# React Testing Conventions

## Environment

Tests run in jsdom. `vitest.config.ts` sets:

```ts
test: {
    silent: 'passed-only',
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
}
```

The setup file imports `@testing-library/jest-dom/vitest` to extend `expect` with DOM matchers (`toBeInTheDocument`, `toHaveAttribute`, `toHaveTextContent`, etc.).

## Imports

```ts
import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UiProvider } from '@radoslavirha/react-ui-kit';
```

## Mock lifecycle

Restore mocks and reset the browser location after each test:

```ts
afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
});
```

## Mocking `fetch`

Replace `globalThis.fetch` with a typed `vi.fn()` for tests that make HTTP calls. It builds a new `Response` per call,
because a body can be read only once:

```ts
const okJson = (body: unknown): Response => new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
});

const mockFetch = (response: () => Response) => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(() => Promise.resolve(response()));
    Object.assign(globalThis, { fetch: fetchMock });
    return fetchMock;
};
```

## Rendering components

Render inside react-ui-kit's `UiProvider` with `env="test"`: a Mantine component throws without it. Pass the minimum required
props. Several tests render the same component: a `setup()` renders it and returns the handlers.

```tsx
const setup = (node: GraphNode, knowledgeBase?: KnowledgeBase) => {
    const handlers = { onFolderChange: vi.fn(), onShowAround: vi.fn(), onPreview: vi.fn(), onClose: vi.fn() };
    render(
        <UiProvider env="test">
            <NodePanel node={node} knowledgeBase={knowledgeBase} {...handlers} />
        </UiProvider>
    );
    return handlers;
};
```

## Querying the DOM

Prefer queries in this order (most semantic → least):

| Query | When to use |
|---|---|
| `getByRole` | Interactive elements (button, link, heading, img, etc.) |
| `getByLabelText` | Form fields associated with a `<label>` |
| `getByText` | Visible text content |
| `getByTestId` | Last resort when no semantic query works |

- Use `getBy*` when the element must exist (throws if absent)
- Use `findBy*` for async elements that appear after data loads
- Use `queryBy*` only when asserting an element is absent

```ts
// preferred
const heading = screen.getByRole('heading', { name: 'A' });
const link = screen.getByRole('link', { name: 'Open on GitHub' });
const input = screen.getByLabelText('Local folder of development');

// async
await waitFor(() => expect(screen.getByText('content/a.md')).toBeInTheDocument());
// or
const el = await screen.findByText('content/a.md');

// asserting absence
expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
```

## User interactions

Use `@testing-library/user-event` for realistic user events:

```ts
const { onFolderChange } = setup(doc, kb);

await userEvent.type(screen.getByLabelText('Local folder of development'), '/new');
await userEvent.click(screen.getByRole('button', { name: 'Save' }));

expect(onFolderChange).toHaveBeenCalledExactlyOnceWith('/new');
```

## Test data

Define typed constants or factory functions at the top of the test file:

```ts
const kb: KnowledgeBase = {
    id: 'dev',
    linkId: 'development',
    level: 'READER',
    source: 'GIT',
    git: { webUrl: 'https://github.com/jdoe/kb', branch: 'main', contentRoot: 'content/' }
};
```

## Assertions

```ts
// element presence
expect(screen.getByRole('heading', { name: 'A' })).toBeInTheDocument();

// attribute check
expect(link).toHaveAttribute('href', 'https://github.com/jdoe/kb/blob/main/content/a.md');

// fetch called correctly
expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/knowledge-bases');
expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer token-abc');
```

## API client tests (pure unit, no rendering)

Test the client and the mappers directly, without mounting any component:

```ts
describe('KnowledgeBaseApiClient', () => {
    it('lists the knowledge bases', async () => {
        expect.assertions(2);
        const fetchMock = mockFetch(() => okJson({ knowledgeBases: [] }));
        const client = new KnowledgeBaseApiClient('http://api.test', { getAccessToken: () => 'token-abc' });

        await expect(client.getKnowledgeBases()).resolves.toEqual({ knowledgeBases: [] });

        expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/knowledge-bases');
    });
});
```

## File organization

- Test files co-located with source: `NodePanel.spec.tsx` next to `NodePanel.tsx`
- Naming: `<ComponentName>.spec.tsx` for components, `<module>.spec.ts` for non-JSX modules
- One spec per source file: new tests go into the existing spec, inside the matching `describe`.
  Never add a second spec for the same source file (`NodePanel.bug.spec.tsx`, ...)
- `pages/**` are excluded from coverage — exercise via `App.spec.tsx` or e2e

## Coverage thresholds

70% lines/statements/functions/branches. `src/pages/**` is excluded.
