import type { KnowledgeBaseConfig } from '../config/KnowledgeBaseConfig.ts';

/** One repository whose docs are mirrored. */
export interface MirrorSource {
    /** Its name, under the owner of the knowledge base's repository. */
    readonly repo: string;
    /** Reading it needs a token of its own. */
    readonly private: boolean;
    /** Git pathspecs of the docs. */
    readonly paths: readonly string[];
}

/** The `mirror` block of a knowledge base's `kb.yaml`. */
export interface MirrorSettings {
    /** The folder that holds one folder per source, relative to the repository root. */
    readonly root: string;
    readonly sources: readonly MirrorSource[];
}

/** Reads and checks the `mirror` block. */
export class MirrorSettingsReader {
    // The name becomes a folder that is deleted and written again, so it must be one path segment.
    private static readonly NAME = /^(?!\.{1,2}$)[\w.-]+$/;

    /** `undefined` when the block lists no sources: `mirror.root` alone is a setting of others too. */
    public static read(config: KnowledgeBaseConfig): MirrorSettings | undefined {
        const mirror = config.settings.optionalBlock('mirror');

        if (!mirror?.has('sources')) {
            return undefined;
        }

        return {
            root: mirror.path('root'),
            sources: mirror.blocks('sources').map((source) => {
                const repo = source.text('repo');

                if (!MirrorSettingsReader.NAME.test(repo)) {
                    throw new Error(`${source.nameOf('repo')} must be the name of a repository without its owner, not ${repo}`);
                }

                const paths = source.texts('paths');

                // Without a pathspec git lists every file, so an empty list would copy the whole repository.
                if (paths.length === 0) {
                    throw new Error(`${source.nameOf('paths')} must name at least one path`);
                }

                return { repo, private: source.flag('private'), paths };
            })
        };
    }
}
