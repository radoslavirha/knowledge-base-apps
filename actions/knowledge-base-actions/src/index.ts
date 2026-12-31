import { appendFileSync } from 'node:fs';
import { Command } from './Command.ts';

const outputs = Object.entries(new Command(process.env).run()).map(([name, value]) => `${name}=${value}\n`);

// Set by the runner; absent in a local run.
if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, outputs.join(''));
}
