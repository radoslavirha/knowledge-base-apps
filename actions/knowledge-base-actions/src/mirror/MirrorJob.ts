/** One repository to mirror, and where its copy goes. */
export interface MirrorJob {
    /** Checkout of the repository, with full history. */
    readonly source: string;
    /** Folder the mirror is written to. Wiped on every run. */
    readonly destination: string;
    /** Git pathspecs of the docs. */
    readonly paths: readonly string[];
    /** The repository's name without its owner. */
    readonly name: string;
    /** The repository as `owner/name`. */
    readonly repository: string;
    /** Server of the repository, used in web links. */
    readonly serverUrl: string;
    /** Name of the running workflow. */
    readonly workflow: string;
}
