import * as vscode from "vscode";
import * as glob from "glob";
import * as fs from "fs-extra";
import { log, delay } from "./util";
import * as chokidar from "chokidar";

export const globPromise = (pattern: string) => {
    return new Promise<string[]>((resolve, reject) => {
        glob(pattern, (err, matches) => {
            if (err) {
                reject(err);
            } else {
                resolve(matches);
            }
        });
    });
};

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

class GlobWatcher implements IGlobWatcher {

    private static readonly GLOB_CHECK_MULTIPLIER = 4;
    private static readonly FILE_CHECK_INTERVAL = 500;

    private countDown = 0;
    private timer: NodeJS.Timer | undefined;
    private firstTick = true;

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();

    private readonly files = new Map<string, fs.Stats>();

    private lastFile: string | null = null;

    public get onChange(): vscode.Event<GlobChange> {
        return this._onChange.event;
    }

    public LastFile() {

        //TODO review

        if (this.lastFile) {
            if (this.files.has(this.lastFile)) {
                return this.lastFile;
            } else {
                this.lastFile = null;
            }
        }

        //fallback to last modified

        let maxMtime = 0;
        let lastFile: string | null = null;

        for (const [file, stat] of this.files.entries()) {
            const mtime = stat.mtime.getTime();
            if (mtime > maxMtime) {
                maxMtime = mtime;
                lastFile = file;
            }
        }

        this.lastFile = lastFile;

        return lastFile;
    }

    constructor(private readonly Pattern: string) {
    }

    public async startWatch() {
        this.countDown = 0;
        await this.tick();
    }

    private async tick() {
        if (this.countDown <= 0) {
            this.countDown = GlobWatcher.GLOB_CHECK_MULTIPLIER;

            const newFiles = await globPromise(this.Pattern);

            for (const file of newFiles) {
                await this.checkFile(file);
            }

            this.firstTick = false;

            for (const file of this.files.keys()) {
                if (newFiles.indexOf(file) < 0) {
                    //deleted
                    this.files.delete(file);
                    this._onChange.fire({
                        type: "deleted",
                        filename: file,
                        pattern: this.Pattern
                    });
                }
            }
        } else {
            for (const file of this.files.keys()) {
                await this.checkFile(file);
            }
        }
        this.countDown--;
        this.timer = setTimeout(() => {
            this.tick();
        }, GlobWatcher.FILE_CHECK_INTERVAL);
    }

    private async checkFile(filename: string) {
        try {
            const stat = await fs.stat(filename);
            const prevStat = this.files.get(filename);
            this.files.set(filename, stat);
            if (prevStat) {
                if (stat.mtime.getTime() !== prevStat.mtime.getTime()
                    || stat.size !== prevStat.size) {
                    //changed file
                    this.lastFile = filename;
                    this._onChange.fire({
                        type: "changed",
                        filename: filename,
                        pattern: this.Pattern
                    });
                }
            } else {
                //new file
                //this way we know if the file was there
                //or was just created
                if (!this.firstTick) {
                    this.lastFile = filename;
                }
                this._onChange.fire({
                    type: "first",
                    filename: filename,
                    pattern: this.Pattern
                });
            }
        } catch (err) {
            if (err && err.code === "ENOENT") {
                //deleted
                this.files.delete(filename);
                this._onChange.fire({
                    type: "deleted",
                    filename: filename,
                    pattern: this.Pattern
                });
            }
        }
    }

    public dispose() {
        if (this.timer) {
            clearTimeout(this.timer);
        }
        this.files.clear();
    }
}

export const GlobWatcherConstructable: IGlobWatcherConstructor = GlobWatcher;

class ChokidarGlobWatcher implements IGlobWatcher {

    private static readonly Interval: number = 500;

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();
    private readonly watcher: chokidar.FSWatcher;

    private lastFile: string | null = null;

    private onFirst: (() => void) | null = null;

    constructor(private readonly Pattern: string) {
        //TODO find best options, make configurable
        this.watcher = chokidar.watch(Pattern, {
            usePolling: true,
            interval: ChokidarGlobWatcher.Interval,
        })
            .on("add", (path: string, stat: fs.Stats) => {
                this.lastFile = path;
                this._onChange.fire({
                    type: "first",
                    filename: path,
                    pattern: this.Pattern
                });
            })
            .on("change", (path: string, stat: fs.Stats) => {
                this.lastFile = path;
                this._onChange.fire({
                    type: "changed",
                    filename: path,
                    pattern: this.Pattern
                });
            })
            .on("unlink", (path) => {
                if (this.lastFile === path) {
                    this.lastFile = null;
                }
                this._onChange.fire({
                    type: "deleted",
                    filename: path,
                    pattern: this.Pattern
                });
            });
    }
    public get onChange(): vscode.Event<GlobChange> {
        return this._onChange.event;
    }
    public LastFile(): string | null {
        return this.lastFile;
    }
    public async startWatch(): Promise<void> {
        //this is needed because the firs event comes after ChokidarGlobWatcher.Interval ms
        //TODO is there a better fix?
        return delay(ChokidarGlobWatcher.Interval);
    }
    public dispose() {
        this.watcher.close();
    }

}

export const ChokidarGlobWatcherConstructable: IGlobWatcherConstructor = ChokidarGlobWatcher;