import { MirrorFeature } from './mirror/MirrorFeature.ts';
import { RoadmapWriter } from './roadmap/RoadmapWriter.ts';

type Environment = Record<string, string | undefined>;

/** One step of the shared workflow, configured by the environment of the step. */
export class Command {
    private readonly env: Environment;

    public constructor(env: Environment) {
        this.env = env;
    }

    /** Runs the command that `INPUT_COMMAND` names and returns the outputs of the step. */
    public run(): Record<string, string> {
        const command = this.required('INPUT_COMMAND');

        switch (command) {
            case 'mirror-sources':
                return { sources: JSON.stringify(new MirrorFeature(this.path).sources(this.env.INPUT_REPOS ?? '')) };
            case 'mirror':
                return new MirrorFeature(this.path).mirror(this.required('INPUT_REPO'), this.required('INPUT_SOURCE'), {
                    owner: this.required('GITHUB_REPOSITORY_OWNER'),
                    serverUrl: this.required('GITHUB_SERVER_URL'),
                    workflow: this.required('GITHUB_WORKFLOW')
                });
            case 'roadmap':
                return { page: new RoadmapWriter(this.path).run() ?? '' };
            default:
                throw new Error(`${command} is not a command`);
        }
    }

    /** Checkout of the knowledge base. */
    private get path(): string {
        return this.env.INPUT_PATH?.trim() || '.';
    }

    private required(key: string): string {
        const value = this.env[key]?.trim();

        if (!value) {
            throw new Error(`${key} is required`);
        }

        return value;
    }
}
