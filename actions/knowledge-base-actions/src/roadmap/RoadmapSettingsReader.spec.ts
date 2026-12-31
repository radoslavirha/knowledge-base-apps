import { afterEach, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { KnowledgeBaseConfig } from '../config/KnowledgeBaseConfig.ts';
import { TestKnowledgeBase } from '../test/TestKnowledgeBase.ts';
import type { RoadmapSettings } from './RoadmapSettings.ts';
import { RoadmapSettingsReader } from './RoadmapSettingsReader.ts';

describe('RoadmapSettingsReader', () => {
    let knowledgeBase: TestKnowledgeBase;

    afterEach(() => knowledgeBase.remove());

    const settings = (kbYaml?: string, okConfig?: string): RoadmapSettings | undefined => {
        knowledgeBase = new TestKnowledgeBase(kbYaml);

        if (okConfig !== undefined) {
            knowledgeBase.write('.ok/config.yml', okConfig);
        }

        return RoadmapSettingsReader.read(new KnowledgeBaseConfig(knowledgeBase.directory));
    };

    /** The test settings with the value at a dotted path replaced; `undefined` removes it. */
    const changed = (path: string, value: unknown): string => {
        const data = parse(TestKnowledgeBase.KB_YAML);
        const keys = path.split('.');
        const last = keys.pop()!;

        keys.reduce((parent, key) => parent[key], data)[last] = value;

        return stringify(data);
    };

    it('reads the roadmap block', () => {
        expect(settings()).toEqual({
            contentRoot: 'docs/',
            output: 'docs/plan.md',
            frontmatter: undefined,
            waitsFor: 'after',
            startWhen: 'condition',
            stage: { key: 'phase', running: ['building'], finished: ['shipped'], closed: ['rejected', 'moved'] }
        });
    });

    it.each([
        ['content.dir of .ok/config.yml', 'content:\n  dir: notes\n', 'notes/'],
        ['contentRoot when .ok/config.yml names no folder', 'other: 1\n', 'docs/'],
        ['contentRoot when .ok/config.yml is empty', '', 'docs/']
    ])('takes the content folder from %s', (_name, okConfig, expected) => {
        expect(settings(undefined, okConfig)?.contentRoot).toBe(expected);
    });

    it.each([
        'roadmap.output',
        'roadmap.waitsFor',
        'roadmap.startWhen',
        'roadmap.stage',
        'roadmap.stage.key',
        'roadmap.stage.running',
        'roadmap.stage.finished',
        'roadmap.stage.closed'
    ])('fails without %s', (path) => {
        expect(() => settings(changed(path, undefined))).toThrow(`${path} in kb.yaml is required`);
    });

    it.each([
        ['without the block', 'mirror:\n  root: mirror/\n'],
        ['with an empty kb.yaml', '']
    ])('is off %s', (_name, kbYaml) => {
        expect(settings(kbYaml)).toBeUndefined();
    });

    it('is off without kb.yaml', () => {
        knowledgeBase = new TestKnowledgeBase();

        expect(RoadmapSettingsReader.read(new KnowledgeBaseConfig(`${knowledgeBase.directory}/missing`))).toBeUndefined();
    });

    it('fails for a block without content', () => {
        expect(() => settings('contentRoot: docs/\nroadmap:\n')).toThrow('roadmap in kb.yaml is required');
    });

    it('fails without a content folder', () => {
        expect(() => settings(changed('contentRoot', undefined))).toThrow('contentRoot in kb.yaml is required');
    });

    it.each([
        ['roadmap', 'x', 'must be a mapping'],
        ['roadmap.frontmatter', ['x'], 'must be a mapping'],
        ['roadmap.waitsFor', ['x'], 'must be a text'],
        ['roadmap.startWhen', ' ', 'must be a text'],
        ['roadmap.stage.finished', 'shipped', 'must be a list of texts'],
        ['roadmap.stage.closed', [1], 'must be a list of texts'],
        ['roadmap.output', '../plan.md', 'must be a path inside the repository'],
        ['roadmap.output', '/plan.md', 'must be a path inside the repository']
    ])('refuses %s: %j', (path, value, message) => {
        expect(() => settings(changed(path, value))).toThrow(new RegExp(`${path}.* ${message}`));
    });

    it('names the file that does not parse', () => {
        expect(() => settings(undefined, 'content: [')).toThrow('.ok/config.yml does not parse');
    });
});
