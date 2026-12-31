import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { parse } from 'yaml';
import { SettingsBlock } from './SettingsBlock.ts';

/** The settings a knowledge base's repository holds. Each feature reads its own block. */
export class KnowledgeBaseConfig {
    private static readonly KB_YAML = 'kb.yaml';
    private static readonly OK_CONFIG = '.ok/config.yml';

    /** The top level of `kb.yaml`; empty when there is no such file. */
    public readonly settings: SettingsBlock;

    private readonly root: string;

    /** @param root Checkout of the knowledge base. */
    public constructor(root: string) {
        this.root = root;
        this.settings = this.file(KnowledgeBaseConfig.KB_YAML);
    }

    /** The folder with the documents, relative to the repository root and ending in `/`. */
    public contentRoot(): string {
        const content = this.file(KnowledgeBaseConfig.OK_CONFIG).optionalBlock('content');

        if (content?.has('dir')) {
            return posix.join(content.path('dir'), './');
        }

        if (!this.settings.has('contentRoot')) {
            throw new Error(`content.dir in ${KnowledgeBaseConfig.OK_CONFIG} or contentRoot in ${KnowledgeBaseConfig.KB_YAML} is required`);
        }

        return posix.join(this.settings.path('contentRoot'), './');
    }

    private file(name: string): SettingsBlock {
        const path = join(this.root, name);

        if (!existsSync(path)) {
            return new SettingsBlock({}, name);
        }

        try {
            const data: unknown = parse(readFileSync(path, 'utf8'), { schema: 'core' });

            return new SettingsBlock(SettingsBlock.isMapping(data) ? data : {}, name);
        } catch (error) {
            throw new Error(`${name} does not parse: ${String(error)}`, { cause: error });
        }
    }
}
