import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A throwaway knowledge base in a temporary folder, with made-up names for its keys and stages. */
export class TestKnowledgeBase {
    public static readonly KB_YAML = [
        'contentRoot: docs/',
        'roadmap:',
        '  output: docs/plan.md',
        '  waitsFor: after',
        '  startWhen: condition',
        '  stage:',
        '    key: phase',
        '    running: [building]',
        '    finished: [shipped]',
        '    closed: [rejected, moved]',
        ''
    ].join('\n');

    public readonly directory: string = mkdtempSync(join(tmpdir(), 'knowledge-base-'));

    public constructor(kbYaml: string = TestKnowledgeBase.KB_YAML) {
        this.write('kb.yaml', kbYaml);
    }

    public write(file: string, content: string): void {
        const target = join(this.directory, file);

        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, content);
    }

    public read(file: string): string {
        return readFileSync(join(this.directory, file), 'utf8');
    }

    public exists(path: string): boolean {
        return existsSync(join(this.directory, path));
    }

    public remove(): void {
        rmSync(this.directory, { recursive: true, force: true });
    }
}
