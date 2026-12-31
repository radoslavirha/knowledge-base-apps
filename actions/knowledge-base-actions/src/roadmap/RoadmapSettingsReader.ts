import type { KnowledgeBaseConfig } from '../config/KnowledgeBaseConfig.ts';
import type { RoadmapSettings } from './RoadmapSettings.ts';

/** Reads and checks the `roadmap` block of `kb.yaml`. */
export class RoadmapSettingsReader {
    /** `undefined` when there is no such block. */
    public static read(config: KnowledgeBaseConfig): RoadmapSettings | undefined {
        const roadmap = config.settings.optionalBlock('roadmap');

        if (!roadmap) {
            return undefined;
        }

        const stage = roadmap.block('stage');

        return {
            contentRoot: config.contentRoot(),
            output: roadmap.path('output'),
            frontmatter: roadmap.has('frontmatter') ? roadmap.mapping('frontmatter') : undefined,
            waitsFor: roadmap.text('waitsFor'),
            startWhen: roadmap.text('startWhen'),
            stage: {
                key: stage.text('key'),
                running: stage.texts('running'),
                finished: stage.texts('finished'),
                closed: stage.texts('closed')
            }
        };
    }
}
