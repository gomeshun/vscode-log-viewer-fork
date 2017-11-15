import * as vscode from "vscode";
import * as fse from "fs-extra";
import * as config from "./config";
import { FileInfo, lsPattern } from "./fsUtil";
import { PathGlob, toPathGlob } from "./mmUtil";

export type GlobChangeType = "first" | "changed" | "deleted";

export interface GlobChange {
    readonly type: GlobChangeType;
    readonly pattern: string;
    readonly filename: string;
}

export interface IGlobWatcherConstructor {
    new(pattern: string): IGlobWatcher;
}

export interface IGlobWatcher extends vscode.Disposable {
    readonly onChange: vscode.Event<GlobChange>;
    LastFile(): string | null;
    startWatch(): Promise<void>;
}

const defaulOptions: Readonly<config.WatchOptions> = Object.freeze({
    fileCheckInterval: 500,
    fileListInterval: 2000,
    ignorePattern: "(node_modules|.git)",
});

function getWatchOptionsByPattern(pattern: string): config.WatchOptions {
    // copy
    const opts = Object.assign({}, defaulOptions);

    const ws = config.get("watch");
    const gopts = config.get("options");

    Object.assign(opts, gopts);

    if (ws) {
        for (const w of ws) {
            if (typeof w !== "string") {
                if (w.pattern === pattern) {
                    Object.assign(opts, w.options);
                    break;
                }
            }
        }
    }

    return opts;
}

class SimpleGlobWatcher implements IGlobWatcher {

    private readonly options: config.WatchOptions;

    private fileTimer: NodeJS.Timer | undefined;
    private globTimer: NodeJS.Timer | undefined;

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();

    private lastFile: FileInfo | null = null;
    private readonly pathGlob: PathGlob;

    public get onChange(): vscode.Event<GlobChange> {
        return this._onChange.event;
    }

    public LastFile() {
        if (this.lastFile) {
            return this.lastFile.fullPath;
        } else {
            return null;
        }
    }

    constructor(private readonly pattern: string) {
        this.options = getWatchOptionsByPattern(pattern);
        this.pathGlob = toPathGlob(pattern);
    }

    public async startWatch() {
        this.fileTick();
        await this.globTick();
    }

    private async fileTick() {
        if (this.lastFile) {
            try {
                const newStat = await fse.stat(this.lastFile.fullPath);
                if (newStat.mtime.getTime() !== this.lastFile.stats.mtime.getTime()
                    || newStat.size !== this.lastFile.stats.size) {
                    this._onChange.fire({
                        type: "changed",
                        filename: this.lastFile.fullPath,
                        pattern: this.pattern
                    });
                }
            } catch (err) {
                console.error(err);
                const file = this.lastFile.fullPath;
                this.lastFile = null;
                this._onChange.fire({
                    type: "deleted",
                    filename: file,
                    pattern: this.pattern
                });
            }
        }

        this.fileTimer = setTimeout(() => this.fileTick(), this.options.fileCheckInterval);
    }

    private async globTick() {

        let maxMTime = 0;
        let maxFI: FileInfo | undefined;

        await lsPattern(this.pathGlob, this.options.ignorePattern, (fi) => {
            const mt = fi.stats.mtime.getTime();
            if (mt > maxMTime) {
                maxMTime = mt;
                maxFI = fi;
            }
        }, console.error);

        if (maxFI) {
            let newLastFile = false;
            if (this.lastFile) {
                if (maxFI.fullPath !== this.lastFile.fullPath) {
                    newLastFile = true;
                }
            } else {
                newLastFile = true;
            }
            if (newLastFile) {
                this.lastFile = maxFI;
                this._onChange.fire({
                    type: "deleted",
                    filename: maxFI.fullPath,
                    pattern: this.pattern
                });
            }
        } else {
            if (this.lastFile) {
                const file = this.lastFile.fullPath;
                this.lastFile = null;
                this._onChange.fire({
                    type: "deleted",
                    filename: file,
                    pattern: this.pattern
                });
            }
        }

        this.globTimer = setTimeout(() => this.globTick(), this.options.fileListInterval);
    }

    public dispose() {
        if (this.fileTimer) {
            clearTimeout(this.fileTimer);
        }
        if (this.globTimer) {
            clearTimeout(this.globTimer);
        }
    }
}

export const SimpleGlobWatcherConstructable: IGlobWatcherConstructor = SimpleGlobWatcher;