/** Which frontmatter key holds a document's stage, and what its values mean. */
export interface StageSettings {
    readonly key: string;
    /** Work is going on. */
    readonly running: readonly string[];
    /** The work is done, so whatever waits for it can start. */
    readonly finished: readonly string[];
    /** Nothing more happens in the document, although the work is not done. */
    readonly closed: readonly string[];
}

/** The `roadmap` block of a knowledge base's `kb.yaml`, and its content folder. */
export interface RoadmapSettings {
    /** The folder with the documents, relative to the repository root and ending in `/`. */
    readonly contentRoot: string;
    /** The page to write, relative to the repository root. */
    readonly output: string;
    /** Frontmatter of the page; `undefined` for a page without. */
    readonly frontmatter: Readonly<Record<string, unknown>> | undefined;
    /** The key that names the documents a document waits for. */
    readonly waitsFor: string;
    /** The key that holds a condition outside the knowledge base. */
    readonly startWhen: string;
    readonly stage: StageSettings;
}
