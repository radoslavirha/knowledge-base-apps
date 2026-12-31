import { afterEach, describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { KnowledgeBaseConfig } from '../config/KnowledgeBaseConfig.ts';
import { TestKnowledgeBase } from '../test/TestKnowledgeBase.ts';
import type { MirrorSettings } from './MirrorSettings.ts';
import { MirrorSettingsReader } from './MirrorSettingsReader.ts';

describe('MirrorSettingsReader', () => {
    let knowledgeBase: TestKnowledgeBase;

    afterEach(() => knowledgeBase.remove());

    const settings = (mirror: unknown): MirrorSettings | undefined => {
        knowledgeBase = new TestKnowledgeBase(stringify({ mirror }));

        return MirrorSettingsReader.read(new KnowledgeBaseConfig(knowledgeBase.directory));
    };

    it('reads the sources, public unless they say otherwise', () => {
        expect(settings({
            root: 'copies/',
            sources: [{ repo: 'app', paths: ['README.md'] }, { repo: '.github', private: true, paths: ['docs'] }]
        })).toEqual({
            root: 'copies/',
            sources: [
                { repo: 'app', private: false, paths: ['README.md'] },
                { repo: '.github', private: true, paths: ['docs'] }
            ]
        });
    });

    it.each([
        ['the block', undefined],
        ['sources', { root: 'copies/' }]
    ])('is off without %s', (_name, mirror) => {
        expect(settings(mirror)).toBeUndefined();
    });

    const source = { repo: 'app', paths: ['README.md'] };

    it.each([
        ['mirror', 'copies/', 'mirror in kb.yaml must be a mapping'],
        ['root', { sources: [source] }, 'mirror.root in kb.yaml is required'],
        ['root outside', { root: '../copies', sources: [source] }, 'mirror.root in kb.yaml must be a path inside the repository'],
        ['sources without a value', { root: 'copies/', sources: null }, 'mirror.sources in kb.yaml is required'],
        ['sources', { root: 'copies/', sources: ['app'] }, 'mirror.sources in kb.yaml must be a list of mappings'],
        ['repo', { root: 'copies/', sources: [source, { paths: ['docs'] }] }, 'mirror.sources[1].repo in kb.yaml is required'],
        ['paths', { root: 'copies/', sources: [{ repo: 'app' }] }, 'mirror.sources[0].paths in kb.yaml is required'],
        ['path', { root: 'copies/', sources: [{ ...source, paths: [] }] }, 'mirror.sources[0].paths in kb.yaml must name at least one path'],
        ['private', { root: 'copies/', sources: [{ ...source, private: 'yes' }] }, 'mirror.sources[0].private in kb.yaml must be true or false']
    ])('refuses a missing or wrong %s', (_name, mirror, message) => {
        expect(() => settings(mirror)).toThrow(message);
    });

    it.each(['..', '.', 'octo/app', '../app', 'a b'])('refuses the repository name %j', (repo) => {
        expect(() => settings({ root: 'copies/', sources: [{ ...source, repo }] }))
            .toThrow('mirror.sources[0].repo in kb.yaml must be the name of a repository without its owner');
    });
});
