import type { Nodes } from 'mdast';
import { LinkParser } from '@radoslavirha/knowledge-base-links';
import { parse } from 'yaml';

/** One markdown document of the knowledge base. */
export class KnowledgeBaseDocument {
    /** `---` on the first line, the YAML, then `---` or `...` on a line of its own. */
    private static readonly FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

    /** Path from the repository root. */
    public readonly path: string;
    /** The parsed frontmatter; empty when the document has none. */
    public readonly metadata: Readonly<Record<string, unknown>>;
    private readonly body: string;

    /** Throws when the frontmatter does not parse, or is no mapping. */
    public constructor(path: string, content: string) {
        const match = KnowledgeBaseDocument.FRONTMATTER.exec(content);
        // Core schema: a date stays the text it was written as.
        const metadata: unknown = parse(match?.[1] ?? '', { schema: 'core' }) ?? {};

        if (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata)) {
            throw new Error('Frontmatter is not a mapping');
        }

        this.path = path;
        this.metadata = metadata as Record<string, unknown>;
        this.body = content.slice(match?.[0].length ?? 0);
    }

    /** The frontmatter's `title`, else the first level-1 heading, else the path. Markdown, on one line. */
    public get title(): string {
        const { title } = this.metadata;

        return this.oneLine(typeof title === 'string' ? title : '') || this.heading() || this.path;
    }

    private heading(): string | undefined {
        return LinkParser.parse(this.body).children
            .filter(node => node.type === 'heading' && node.depth === 1)
            .map(node => this.oneLine('children' in node ? node.children.map(child => this.source(child)).join('') : ''))
            .find(text => text !== '');
    }

    /** A heading's part as written, except that a link or an image is only its text: the title becomes a link itself. */
    private source(node: Nodes): string {
        const start = node.position?.start.offset;
        const end = node.position?.end.offset;

        if (node.type === 'image' || node.type === 'imageReference') {
            return node.alt ?? '';
        }

        if (node.type === 'link' || node.type === 'linkReference') {
            return node.children.map(child => this.source(child)).join('');
        }

        if (!('children' in node) || node.children.length === 0) {
            return this.body.slice(start, end);
        }

        return this.body.slice(start, node.children[0].position?.start.offset)
            + node.children.map(child => this.source(child)).join('')
            + this.body.slice(node.children.at(-1)?.position?.end.offset, end);
    }

    private oneLine(text: string): string {
        return text.replace(/\s+/g, ' ').trim();
    }
}
