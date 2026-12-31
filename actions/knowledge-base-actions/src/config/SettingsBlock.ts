import { posix } from 'node:path';

export type Mapping = Record<string, unknown>;

/** A mapping of a settings file. Every error names the setting which is missing or cannot be used. */
export class SettingsBlock {
    private readonly values: Mapping;
    private readonly file: string;
    private readonly prefix: string;

    /**
     * @param file The file the settings are in, for messages.
     * @param prefix What stands before a key in messages, such as `roadmap.`.
     */
    public constructor(values: Mapping, file: string, prefix = '') {
        this.values = values;
        this.file = file;
        this.prefix = prefix;
    }

    public static isMapping(value: unknown): value is Mapping {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
    }

    /** Whether the key is written, also without a value. */
    public has(key: string): boolean {
        return this.values[key] !== undefined;
    }

    /** The setting as messages name it. */
    public nameOf(key: string): string {
        return `${this.prefix}${key} in ${this.file}`;
    }

    public text(key: string): string {
        const value = this.required(key);

        if (typeof value !== 'string' || value.trim() === '') {
            throw new Error(`${this.nameOf(key)} must be a text`);
        }

        return value;
    }

    public texts(key: string): string[] {
        const value = this.required(key);

        if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) {
            throw new Error(`${this.nameOf(key)} must be a list of texts`);
        }

        return value;
    }

    /** `false` when the key is not written. */
    public flag(key: string): boolean {
        const value = this.has(key) ? this.values[key] : false;

        if (typeof value !== 'boolean') {
            throw new Error(`${this.nameOf(key)} must be true or false`);
        }

        return value;
    }

    /** A path that stays inside the repository, normalised. */
    public path(key: string): string {
        const path = this.text(key);
        const normal = posix.normalize(path);

        if (posix.isAbsolute(normal) || normal.split('/')[0] === '..') {
            throw new Error(`${this.nameOf(key)} must be a path inside the repository, not ${path}`);
        }

        return normal;
    }

    public mapping(key: string): Mapping {
        const value = this.required(key);

        if (!SettingsBlock.isMapping(value)) {
            throw new Error(`${this.nameOf(key)} must be a mapping`);
        }

        return value;
    }

    public block(key: string): SettingsBlock {
        return new SettingsBlock(this.mapping(key), this.file, `${this.prefix}${key}.`);
    }

    /** `undefined` when the key is not written. A key without a value is an error, not an absent block. */
    public optionalBlock(key: string): SettingsBlock | undefined {
        return this.has(key) ? this.block(key) : undefined;
    }

    public blocks(key: string): SettingsBlock[] {
        const value = this.required(key);

        if (!Array.isArray(value) || !value.every(item => SettingsBlock.isMapping(item))) {
            throw new Error(`${this.nameOf(key)} must be a list of mappings`);
        }

        return value.map((item, index) => new SettingsBlock(item, this.file, `${this.prefix}${key}[${index}].`));
    }

    private required(key: string): unknown {
        const value = this.values[key];

        if (value === undefined || value === null) {
            throw new Error(`${this.nameOf(key)} is required`);
        }

        return value;
    }
}
