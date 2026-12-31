import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { KnowledgeBaseConfig } from '../config/KnowledgeBaseConfig.ts';
import { KnowledgeBase } from './KnowledgeBase.ts';
import { Roadmap } from './Roadmap.ts';
import { RoadmapPage } from './RoadmapPage.ts';
import { RoadmapSettingsReader } from './RoadmapSettingsReader.ts';
import { WorkflowLog } from '../WorkflowLog.ts';

/** Writes the roadmap page of one knowledge base. */
export class RoadmapWriter {
    private readonly root: string;

    /** @param root Checkout of the knowledge base. */
    public constructor(root: string) {
        this.root = root;
    }

    /** Returns the path of the page, or `undefined` when the feature is off. */
    public run(): string | undefined {
        const settings = RoadmapSettingsReader.read(new KnowledgeBaseConfig(this.root));

        if (!settings) {
            console.log('kb.yaml has no roadmap block: the roadmap is off');

            return undefined;
        }

        const entries = new Roadmap(settings, new KnowledgeBase(this.root, settings).documents()).entries();
        const output = join(this.root, settings.output);

        for (const entry of entries.filter(({ state }) => state === 'fix')) {
            for (const mistake of RoadmapPage.mistakes(entry, ({ path }) => path)) {
                WorkflowLog.warning(`${entry.document.path} ${mistake}`);
            }
        }

        mkdirSync(dirname(output), { recursive: true });
        writeFileSync(output, new RoadmapPage(settings).render(entries));
        console.log(`${settings.output}: ${entries.length} documents`);

        return settings.output;
    }
}
