import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, posix, relative, sep } from 'node:path';
import { KnowledgeBaseDocument } from './KnowledgeBaseDocument.ts';
import type { RoadmapSettings } from './RoadmapSettings.ts';
import { WorkflowLog } from '../WorkflowLog.ts';

/** Reads the documents of a knowledge base. */
export class KnowledgeBase {
    private readonly root: string;
    private readonly settings: RoadmapSettings;

    /** @param root Checkout of the knowledge base. */
    public constructor(root: string, settings: RoadmapSettings) {
        this.root = root;
        this.settings = settings;
    }

    /**
     * The `.md` files of the content folder, sorted by path, without the page itself and what lies in a
     * folder starting with `.`. A document whose frontmatter does not parse is left out with a warning.
     */
    public documents(): KnowledgeBaseDocument[] {
        return this.paths().flatMap((path) => {
            const content = readFileSync(join(this.root, path), 'utf8');

            try {
                return [new KnowledgeBaseDocument(path, content)];
            } catch (error) {
                WorkflowLog.warning(`${path} is skipped: ${error instanceof Error ? error.message : String(error)}`);

                return [];
            }
        });
    }

    private paths(): string[] {
        const { contentRoot, output } = this.settings;
        const folder = join(this.root, contentRoot);

        return readdirSync(folder, { recursive: true, withFileTypes: true })
            .filter(entry => entry.isFile() && extname(entry.name).toLowerCase() === '.md')
            .map(entry => relative(folder, join(entry.parentPath, entry.name)).split(sep))
            .filter(segments => !segments.some(segment => segment.startsWith('.')))
            .map(segments => posix.join(contentRoot, ...segments))
            .filter(path => path !== output)
            .sort();
    }
}
