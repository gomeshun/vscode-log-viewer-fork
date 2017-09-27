import * as vscode from "vscode";
import * as fs from "fs-extra";
import * as pth from "path";
import * as chokidar from "chokidar";
import { log, Deferred } from "./util";
import * as config from "./config";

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

    private static DefaultConfig: chokidar.WatchOptions = {
        usePolling: true,
        ignored: ["**/node_modules", "**/.git"],
        interval: 500,
        binaryInterval: 1500,
        depth: 4
    };

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();
    private readonly watcher: chokidar.FSWatcher;

    private lastFile: string | null = null;

    private readonly firstFileDeferred = new Deferred<void>();

    constructor(private readonly Pattern: string) {
        const cfg = ChokidarGlobWatcher.DefaultConfig;
        const userCfg = config.get("chokidarWatchOptions");
        if (userCfg) {
            Object.assign(cfg, userCfg);
        }
        this.watcher = chokidar.watch(Pattern, cfg)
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
