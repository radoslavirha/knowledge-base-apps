import { LinkResolver } from '@radoslavirha/knowledge-base-links';
import type { KnowledgeBaseDocument } from './KnowledgeBaseDocument.ts';
import type { RoadmapSettings } from './RoadmapSettings.ts';

/** `fix`: the document names one that does not exist or will never be finished. `check`: somebody has to look a condition up. */
export type RoadmapState = 'fix' | 'ready' | 'check' | 'running' | 'waiting';

/** A document on the roadmap. */
export interface RoadmapEntry {
    readonly document: KnowledgeBaseDocument;
    readonly state: RoadmapState;
    readonly stage: string | undefined;
    /** What it waits for and is not finished yet. */
    readonly waitsFor: readonly KnowledgeBaseDocument[];
    /** What it waits for although nothing more happens there. */
    readonly closed: readonly KnowledgeBaseDocument[];
    /** What it names, as written, that is no document of this knowledge base. */
    readonly missing: readonly string[];
    readonly startWhen: string | undefined;
}

/** Decides which documents are on the roadmap, and what can be done about each. */
export class Roadmap {
    private readonly settings: RoadmapSettings;
    private readonly documents: ReadonlyMap<string, KnowledgeBaseDocument>;

    public constructor(settings: RoadmapSettings, documents: readonly KnowledgeBaseDocument[]) {
        this.settings = settings;
        this.documents = new Map(documents.map(document => [document.path, document]));
    }

    /**
     * The documents with one of the two keys and those they wait for, in the order the documents were
     * given. One that is finished or closed is left out.
     */
    public entries(): RoadmapEntry[] {
        const { waitsFor, startWhen } = this.settings;
        const documents = [...this.documents.values()];
        const listed = new Set(documents
            .filter(({ metadata }) => waitsFor in metadata || startWhen in metadata)
            .filter(document => !this.isOver(document))
            .flatMap(document => [document, ...this.targets(document).found]));

        return documents
            .filter(document => listed.has(document) && !this.isOver(document))
            .map(document => this.entry(document));
    }

    /** The document's stage as text; `undefined` when it has none. */
    public stage(document: KnowledgeBaseDocument): string | undefined {
        return this.text(document.metadata[this.settings.stage.key]);
    }

    private entry(document: KnowledgeBaseDocument): RoadmapEntry {
        const { finished, closed } = this.settings.stage;
        const { found, missing } = this.targets(document);
        const parts = {
            document,
            stage: this.stage(document),
            waitsFor: found.filter(target => !this.isIn(target, finished) && !this.isIn(target, closed)),
            closed: found.filter(target => this.isIn(target, closed)),
            missing,
            startWhen: this.text(document.metadata[this.settings.startWhen])
        };

        return { ...parts, state: this.state(parts) };
    }

    /** The first rule that fits decides. */
    private state({ document, waitsFor, closed, missing, startWhen }: Omit<RoadmapEntry, 'state'>): RoadmapState {
        if (this.isIn(document, this.settings.stage.running)) {
            return 'running';
        }

        if (missing.length > 0 || closed.length > 0) {
            return 'fix';
        }

        if (waitsFor.length > 0) {
            return 'waiting';
        }

        return startWhen === undefined ? 'ready' : 'check';
    }

    /** What the document waits for, each once, in the order it is written. */
    private targets(document: KnowledgeBaseDocument): { found: KnowledgeBaseDocument[]; missing: string[] } {
        const found = new Set<KnowledgeBaseDocument>();
        const missing = new Set<string>();

        for (const value of [document.metadata[this.settings.waitsFor] ?? []].flat()) {
            const target = typeof value === 'string' ? this.resolve(value, document) : undefined;

            if (target) {
                found.add(target);
            } else {
                missing.add(typeof value === 'string' && value !== '' ? value : JSON.stringify(value));
            }
        }

        return { found: [...found], missing: [...missing] };
    }

    private resolve(path: string, { path: id }: KnowledgeBaseDocument): KnowledgeBaseDocument | undefined {
        const link = LinkResolver.resolve(path, { id, roots: { contentRoot: this.settings.contentRoot } });

        return link?.state === 'internal' ? this.documents.get(link.target) : undefined;
    }

    private isOver(document: KnowledgeBaseDocument): boolean {
        const { finished, closed } = this.settings.stage;

        return this.isIn(document, finished) || this.isIn(document, closed);
    }

    private isIn(document: KnowledgeBaseDocument, stages: readonly string[]): boolean {
        const stage = this.stage(document);

        return stage !== undefined && stages.includes(stage);
    }

    /** A value as text on one line; `undefined` for an empty one. */
    private text(value: unknown): string | undefined {
        if (value === undefined || value === null) {
            return undefined;
        }

        return (typeof value === 'object' ? JSON.stringify(value) : String(value)).replace(/\s+/g, ' ').trim() || undefined;
    }
}
