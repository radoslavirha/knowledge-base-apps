import { join } from 'node:path';
import { KnowledgeBaseConfig } from '../config/KnowledgeBaseConfig.ts';
import { Mirror } from './Mirror.ts';
import type { MirrorJob } from './MirrorJob.ts';
import type { MirrorSettings, MirrorSource } from './MirrorSettings.ts';
import { MirrorSettingsReader } from './MirrorSettingsReader.ts';

/** Mirrors the docs of other repositories into one knowledge base. */
export class MirrorFeature {
    private readonly root: string;
    private readonly settings: MirrorSettings | undefined;

    /** @param root Checkout of the knowledge base. */
    public constructor(root: string) {
        this.root = root;
        this.settings = MirrorSettingsReader.read(new KnowledgeBaseConfig(root));
    }

    /**
     * The sources to mirror now, none when the feature is off.
     *
     * @param requested Names of repositories separated by whitespace; empty for all. An unknown name is skipped.
     */
    public sources(requested: string): Pick<MirrorSource, 'repo' | 'private'>[] {
        if (!this.settings) {
            console.log('kb.yaml has no mirror.sources: the mirror is off');

            return [];
        }

        const names = requested.split(/\s+/).filter(name => name !== '');
        const known = this.settings.sources.filter(({ repo }) => names.length === 0 || names.includes(repo));

        for (const name of names.filter(name => !known.some(({ repo }) => repo === name))) {
            console.log(`${name} is not in mirror.sources: skipped`);
        }

        return known.map(source => ({ repo: source.repo, private: source.private }));
    }

    /**
     * Mirrors one source.
     *
     * @param name The source's `repo` in `kb.yaml`.
     * @param checkout Checkout of the source, with full history.
     * @returns The folder written, from the root of the knowledge base, and the mirrored commit.
     */
    public mirror(
        name: string,
        checkout: string,
        run: { owner: string } & Pick<MirrorJob, 'serverUrl' | 'workflow'>
    ): { folder: string; commit: string } {
        const source = this.settings?.sources.find(({ repo }) => repo === name);

        if (!this.settings || !source) {
            throw new Error(`${name} is not in mirror.sources of kb.yaml`);
        }

        const folder = join(this.settings.root, name);
        const commit = new Mirror({
            source: checkout,
            destination: join(this.root, folder),
            paths: source.paths,
            name,
            repository: `${run.owner}/${name}`,
            serverUrl: run.serverUrl,
            workflow: run.workflow
        }).run();

        return { folder, commit };
    }
}
