import { describe, expect, it } from 'vitest';
import { KnowledgeBaseDocument } from './KnowledgeBaseDocument.ts';
import { Roadmap, type RoadmapEntry } from './Roadmap.ts';
import type { RoadmapSettings } from './RoadmapSettings.ts';

describe('Roadmap', () => {
    const settings: RoadmapSettings = {
        contentRoot: 'docs/',
        output: 'docs/plan.md',
        frontmatter: undefined,
        waitsFor: 'after',
        startWhen: 'condition',
        stage: { key: 'phase', running: ['building'], finished: ['shipped'], closed: ['rejected', 'moved'] }
    };

    /** The entries of documents given as `docs/<name>.md` with their frontmatter. */
    const entries = (documents: Record<string, string>): Record<string, RoadmapEntry> => Object.fromEntries(
        new Roadmap(settings, Object.entries(documents)
            .map(([name, yaml]) => new KnowledgeBaseDocument(`docs/${name}.md`, `---\n${yaml}\n---\n`)))
            .entries()
            .map(entry => [entry.document.path.slice('docs/'.length, -'.md'.length), entry])
    );
    const paths = (documents: readonly KnowledgeBaseDocument[]): string[] => documents.map(({ path }) => path);

    it.each([
        ['ready with an empty list', 'after: []', 'ready'],
        ['ready with an empty key', 'after:', 'ready'],
        ['ready when what it waits for is finished', 'after: done.md', 'ready'],
        ['check with a condition', 'condition: v2 is released', 'check'],
        ['check when only the condition is left', 'after: done.md\ncondition: v2 is released', 'check'],
        ['waiting for a document', 'after: open.md', 'waiting'],
        ['waiting before its condition counts', 'after: [done.md, open.md]\ncondition: v2 is released', 'waiting'],
        ['waiting for a document without a stage', 'after: bare.md', 'waiting'],
        ['fix with a document that does not exist', 'after: [open.md, gone.md]', 'fix'],
        ['fix with a closed document', 'after: dropped.md', 'fix'],
        ['running, whatever it names', 'phase: building\nafter: [gone.md, open.md]\ncondition: v2', 'running']
    ])('is %s', (_name, yaml, expected) => {
        const { subject } = entries({
            subject: yaml,
            'open': 'phase: idea',
            'bare': 'x: 1',
            'done': 'phase: shipped',
            'dropped': 'phase: rejected'
        });

        expect(subject.state).toBe(expected);
    });

    it('lists the documents with a key and those they wait for', () => {
        const result = entries({ a: 'after: b.md', b: 'phase: building', c: 'phase: idea', d: 'condition: x' });

        expect(Object.keys(result)).toEqual(['a', 'b', 'd']);
        expect(result.b).toMatchObject({ state: 'running', stage: 'building', waitsFor: [] });
    });

    it('leaves out what is finished or closed, and what only such a document waits for', () => {
        expect(entries({
            a: 'phase: shipped\nafter: x.md',
            b: 'phase: moved\nafter: gone.md',
            x: 'phase: idea',
            c: 'after: a.md'
        })).toEqual({ c: expect.objectContaining({ state: 'ready', waitsFor: [], closed: [] }) });
    });

    it('resolves relative paths, paths from the content folder and anchors, each document once', () => {
        const { 'area/a': entry } = entries({
            'area/a': 'after: [../b.md, /b.md, "/b.md#part", "./c%20d.md"]',
            'b': 'phase: idea',
            'area/c d': 'phase: idea'
        });

        expect(paths(entry.waitsFor)).toEqual(['docs/b.md', 'docs/area/c d.md']);
        expect(entry.missing).toEqual([]);
    });

    it.each([
        ['a path from the repository root', 'docs/b.md', 'docs/b.md'],
        ['a path out of the content folder', '../README.md', '../README.md'],
        ['a URL', 'https://example.com/b.md', 'https://example.com/b.md'],
        ['another knowledge base', 'kb:other/docs/b.md', 'kb:other/docs/b.md'],
        ['an empty text', '""', '""'],
        ['a number', '7', '7']
    ])('finds no document for %s', (_name, value, expected) => {
        expect(entries({ a: `after: ${value}`, b: 'phase: idea' }).a.missing).toEqual([expected]);
    });

    it('separates what an entry waits for from what is closed', () => {
        const { a } = entries({ a: 'after: [b.md, c.md, d.md]', b: 'phase: idea', c: 'phase: rejected', d: 'phase: shipped' });

        expect(paths(a.waitsFor)).toEqual(['docs/b.md']);
        expect(paths(a.closed)).toEqual(['docs/c.md']);
    });

    it.each([
        ['on one line', '|\n  v2 is\n  released', 'v2 is released'],
        ['of a number', '1.14', '1.14'],
        ['that is blank as none', '" "', undefined]
    ])('reads a condition %s', (_name, value, expected) => {
        expect(entries({ a: `condition: ${value}` }).a.startWhen).toBe(expected);
    });

    it('keeps two documents that wait for each other', () => {
        const { a, b } = entries({ a: 'after: b.md', b: 'after: a.md' });

        expect([a.state, b.state]).toEqual(['waiting', 'waiting']);
    });
});
