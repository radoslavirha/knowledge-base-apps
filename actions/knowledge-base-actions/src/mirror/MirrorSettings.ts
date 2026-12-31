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
