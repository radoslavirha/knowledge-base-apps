import { describe, expect, it } from 'vitest';
import { KnowledgeBaseDocument } from './KnowledgeBaseDocument.ts';

describe('KnowledgeBaseDocument', () => {
    const title = (content: string): string => new KnowledgeBaseDocument('docs/a.md', content).title;

    it.each([
        ['the frontmatter', '---\ntitle: From  the\n  frontmatter\n---\n\n# Heading\n', 'From the frontmatter'],
        ['the first level-1 heading', 'Text\n\n## Two\n\n# One\n\n# Other\n', 'One'],
        ['the heading when the title is empty', '---\ntitle: " "\n---\n# One\n', 'One'],
        ['the path when there is no heading', '## Two\n\n```\n# Code\n```\n', 'docs/a.md'],
        ['the path when the heading is empty', '#\n', 'docs/a.md']
    ])('takes the title from %s', (_name, content, expected) => {
        expect(title(content)).toBe(expected);
    });

    it('keeps code and emphasis of a heading, and only the text of its links and images', () => {
        expect(title('# `a` **b [`c`](x.md)** [d][r] ![e](e.png) \\[f\\]\n\n[r]: y.md\n'))
            .toBe('`a` **b `c`** d e \\[f\\]');
    });

    it('reads frontmatter with a byte order mark and CRLF, and dates as text', () => {
        const document = new KnowledgeBaseDocument('docs/a.md', '\uFEFF---\r\ndate: 2026-01-02\r\n---\r\n# One\r\n');

        expect(document.metadata).toEqual({ date: '2026-01-02' });
        expect(document.title).toBe('One');
    });

    it('has no metadata without frontmatter', () => {
        expect(new KnowledgeBaseDocument('docs/a.md', '# One\n').metadata).toEqual({});
    });

    it.each([
        ['is broken', '---\na: [\n---\n'],
        ['repeats a key', '---\na: 1\na: 2\n---\n'],
        ['is a list', '---\n- a\n---\n']
    ])('refuses frontmatter that %s', (_name, content) => {
        expect(() => new KnowledgeBaseDocument('docs/a.md', content)).toThrow();
    });
});
