import * as vscode from "vscode";
import * as fs from "fs-extra";
import * as pth from "path";
import * as chokidar from "chokidar";
import { log, Deferred } from "./util";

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

class ChokidarGlobWatcher implements IGlobWatcher {

    private static readonly Interval: number = 500;

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();
    private readonly watcher: chokidar.FSWatcher;

    private lastFile: string | null = null;

    private readonly firstFileDeferred = new Deferred<void>();

    private static Ignored = ["**/node_modules", "**/.git"];

    constructor(private readonly Pattern: string) {
        //TODO find best options, make configurable
        this.watcher = chokidar.watch(Pattern, {
            usePolling: true,
            interval: ChokidarGlobWatcher.Interval,
            binaryInterval: ChokidarGlobWatcher.Interval * 3,
            depth: 4,
            ignored: ChokidarGlobWatcher.Ignored
        })
            .on("ready", async () => {
                await this.setLastFile();
                this.firstFileDeferred.resolve(undefined);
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

    private async setLastFile() {
        const watched = this.watcher.getWatched();
        let lastFile: string | null = null;
        let lastMTime = 0;
        for (const dir of Object.getOwnPropertyNames(watched)) {
            for (const name of watched[dir]) {
                const file = pth.join(dir, name);
                try {
                    const stat = await fs.stat(file);
                    if (stat.isDirectory()) {
                        continue;
                    }
                    const mtime = stat.mtime.getTime();
                    if (mtime > lastMTime) {
                        lastFile = file;
                        lastMTime = mtime;
                    }
                } catch (err) { }
            }
        }
        this.lastFile = lastFile;
    }

    public LastFile(): string | null {
        return this.lastFile;
    }

    public async startWatch(): Promise<void> {
        return this.firstFileDeferred.promise;
    }

    public dispose() {
        this.watcher.close();
    }

}

export const ChokidarGlobWatcherConstructable: IGlobWatcherConstructor = ChokidarGlobWatcher;
