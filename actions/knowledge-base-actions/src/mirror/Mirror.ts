import { copyFileSync, lstatSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { MirrorJob } from './MirrorJob.ts';
import { GitRepository } from './GitRepository.ts';
import { HistoryWriter } from './HistoryWriter.ts';
import { LinkRewriter } from './LinkRewriter.ts';
import { ReposStamper } from './ReposStamper.ts';

/** Mirrors one repository's docs into the destination folder. */
export class Mirror {
    private readonly job: MirrorJob;
    private readonly repository: GitRepository;

    public constructor(job: MirrorJob) {
        this.job = job;
        this.repository = new GitRepository(job.source);
    }

    /** Returns the sha of the mirrored commit. */
    public run(): string {
        const sha = this.repository.headSha();
        const files = this.mirroredFiles();

        this.copy(files);
        this.rewriteLinks(files);
        this.writeSource(sha);
        console.log(`${this.job.name} @ ${sha.slice(0, 7)}: ${files.length} files`);
        new HistoryWriter(this.job, this.repository).write();
        new ReposStamper(this.job.name).stampFolder(this.job.destination);

        return sha;
    }

    // No symlinks: copying one follows it, to content the paths do not cover, even outside the checkout.
    private mirroredFiles(): string[] {
        const { source, paths } = this.job;

        return this.repository.trackedFiles(paths).filter(file => !lstatSync(join(source, file)).isSymbolicLink());
    }

    private copy(files: string[]): void {
        const { source, destination } = this.job;

        rmSync(destination, { recursive: true, force: true });
        mkdirSync(destination, { recursive: true });

        for (const file of files) {
            const target = join(destination, file);

            mkdirSync(dirname(target), { recursive: true });
            copyFileSync(join(source, file), target);
        }
    }

    private rewriteLinks(files: string[]): void {
        const { destination, repository, serverUrl } = this.job;

        new LinkRewriter(
            files,
            this.repository.trackedFiles([]),
            `${serverUrl}/${repository}`,
            this.repository.branch()
        ).rewriteFolder(destination);
    }

    // No timestamp: an unchanged source must produce an unchanged tree, or the workflow commits every run.
    private writeSource(sha: string): void {
        const { destination, name, repository, serverUrl } = this.job;

        writeFileSync(
            join(destination, '.source'),
            `repo: ${name}\ncommit: ${sha}\nurl: ${serverUrl}/${repository}/tree/${sha}\n`
        );
    }
}
