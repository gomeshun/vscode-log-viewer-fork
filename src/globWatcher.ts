import * as vscode from "vscode";
import * as glob from "glob";
import * as fs from "fs-extra";
import { log } from "./util";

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
}

export type FsChangeType = "first" | "change" | "rename"

export type GlobChange = {
    type: FsChangeType,
    pattern: string,
    filename: string
}

export class GlobWatcher implements vscode.Disposable {

    private static readonly INTERVAL = 2000;

    private readonly Timer: NodeJS.Timer;

    private readonly Watchers: Map<string, fs.FSWatcher> = new Map();

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();

    private readonly files = new Array<string>();

    public get onChange(): vscode.Event<GlobChange> {
        return this._onChange.event;
    }

    public async LastFile() {
        await this.updateFiles();

        let maxAtime = 0;
        let lastFile: string | null = null;

        for (const file of this.files) {
            const stat = await fs.stat(file);
            const atime = stat.atime.getTime();
            if (atime > maxAtime) {
                maxAtime = atime;
                lastFile = file;
            }
        }

        return lastFile;
    }

    constructor(private readonly Pattern: string) {
        this.tick();
    }

    private async updateFiles() {
        const files = await globPromise(this.Pattern);
        this.files.splice(0, this.files.length, ...files);
    }

    private async tick() {
        for (const file of this.Watchers.keys()) {
            await this.checkExists(file);
        }
        await this.updateFiles();
        for (const file of this.files) {
            if (this.Watchers.has(file)) {
                continue;
            }

            this._onChange.fire({
                type: "first",
                filename: file,
                pattern: this.Pattern
            });

            const w = fs.watch(file, (ev, f) => {
                this.onWatchChange(ev as FsChangeType, file);
            });
            this.Watchers.set(file, w);
        }
        setTimeout(() => {
            this.tick();
        }, GlobWatcher.INTERVAL);
    }

    private onWatchChange(changeType: FsChangeType, filename: string) {
        this._onChange.fire({
            type: changeType,
            filename: filename,
            pattern: this.Pattern
        });

        if (changeType === "rename") {
            this.checkExists(filename);
        }
    }

    private async checkExists(filename: string) {
        try {
            await fs.access(filename)
        } catch (err) {
            if (err.code === "ENOENT") {
                //deleted
                const w = this.Watchers.get(filename);
                if (w) {
                    w.close();
                    this.Watchers.delete(filename);
                }
            }
        }
    }

    dispose() {
        clearTimeout(this.Timer);
        for (const watcher of this.Watchers.values()) {
            watcher.close();
        }
        this.Watchers.clear();
    }
}