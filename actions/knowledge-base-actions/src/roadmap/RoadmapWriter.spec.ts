import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestKnowledgeBase } from '../test/TestKnowledgeBase.ts';
import { RoadmapWriter } from './RoadmapWriter.ts';

describe('RoadmapWriter', () => {
    let knowledgeBase: TestKnowledgeBase;
    let log: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        knowledgeBase = new TestKnowledgeBase();
        log = vi.spyOn(console, 'log');
    });

    afterEach(() => {
        vi.restoreAllMocks();
        knowledgeBase.remove();
    });

    const run = (): string => {
        new RoadmapWriter(knowledgeBase.directory).run();

        return knowledgeBase.read('docs/plan.md');
    };

    it('writes the same page again from the same documents, sorted by path', () => {
        knowledgeBase.write('docs/b.md', '---\nafter: a/z.md\n---\n# B\n');
        knowledgeBase.write('docs/a/z.md', '# Z\n');
        knowledgeBase.write('docs/B.MD.txt', '---\nafter: []\n---\n# Text\n');

        const page = run();

        expect(page).toContain('  n1["Z"]\n  n2["B"]\n  n1 --> n2\n');
        expect(page).not.toContain('Text');
        expect(run()).toBe(page);
        expect(log).toHaveBeenLastCalledWith('docs/plan.md: 2 documents');
    });

    it('reads neither the page itself nor hidden folders nor files outside the content folder', () => {
        const content = '---\nafter: []\n---\n# Not listed\n';

        knowledgeBase.write('docs/plan.md', content);
        knowledgeBase.write('docs/.hidden/a.md', content);
        knowledgeBase.write('docs/.b.md', content);
        knowledgeBase.write('README.md', content);

        expect(run()).toContain('No document is on the roadmap.');
    });

    it('writes nothing when kb.yaml has no roadmap block', () => {
        knowledgeBase.write('kb.yaml', 'contentRoot: docs/\n');

        expect(new RoadmapWriter(knowledgeBase.directory).run()).toBeUndefined();
        expect(knowledgeBase.exists('docs')).toBe(false);
        expect(log).toHaveBeenCalledWith('kb.yaml has no roadmap block: the roadmap is off');
    });

    it('creates the folder of the page', () => {
        knowledgeBase.write('kb.yaml', TestKnowledgeBase.KB_YAML.replace('docs/plan.md', 'plans/new/all.md'));
        knowledgeBase.write('docs/a.md', '---\nafter: []\n---\n# A\n');
        new RoadmapWriter(knowledgeBase.directory).run();

        expect(knowledgeBase.read('plans/new/all.md')).toContain('- [A](../../docs/a.md)');
    });

    it('skips a document whose frontmatter does not parse, with a warning on one line', () => {
        knowledgeBase.write('docs/a.md', '---\nafter: [\n---\n# A\n');
        knowledgeBase.write('docs/b.md', '---\nafter: []\n---\n# B\n');

        expect(run()).not.toContain('[A]');
        expect(log).toHaveBeenCalledWith(expect.stringMatching(/^::warning::docs\/a\.md is skipped: .+$/));
    });

    it('warns about each mistake under Fix and goes on', () => {
        knowledgeBase.write('docs/a.md', '---\nafter: [gone.md, 100%.md, c.md]\n---\n# A\n');
        knowledgeBase.write('docs/b.md', '---\nphase: building\nafter: gone.md\n---\n# B\n');
        knowledgeBase.write('docs/c.md', '---\nphase: rejected\n---\n# C\n');

        expect(run()).toContain('## Fix');
        expect(log.mock.calls.flat().filter((line: unknown) => String(line).startsWith('::'))).toEqual([
            '::warning::docs/a.md names `gone.md`, which is not a document of this knowledge base',
            '::warning::docs/a.md names `100%25.md`, which is not a document of this knowledge base',
            '::warning::docs/a.md waits for docs/c.md, which will not be finished'
        ]);
    });
});
