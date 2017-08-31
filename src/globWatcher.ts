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

export type GlobChange = {
    pattern: string
    filename: string
}

export class GlobWatcher implements vscode.Disposable {

    private static readonly GLOB_CHECK_INTERVAL = 2000;
    private static readonly FILE_CHECK_INTERVAL = 200;

    private GlobTimer: NodeJS.Timer | undefined;
    private FilesTimer: NodeJS.Timer | undefined;

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();

    private readonly files = new Map<string, fs.Stats>();

    public get onChange(): vscode.Event<GlobChange> {
        return this._onChange.event;
    }

    public LastFile() {
        let maxAtime = 0;
        let lastFile: string | null = null;

        for (const [file, stat] of this.files.entries()) {
            const atime = stat.atime.getTime();
            if (atime > maxAtime) {
                maxAtime = atime;
                lastFile = file;
            }
        }

        return lastFile;
    }

    constructor(private readonly Pattern: string) {
    }

    async startTimer() {
        await this.globTick();
        this.filesTick();
    }

    private async globTick() {
        const files = await globPromise(this.Pattern);
        for (const file of files) {
            await this.checkFile(file);
        }
        for (const file of this.files.keys()) {
            if (files.indexOf(file) < 0) {
                //deleted
                this.files.delete(file);
                this._onChange.fire({
                    filename: file,
                    pattern: this.Pattern
                })
            }
        }
        this.GlobTimer = setTimeout(() => {
            this.globTick();
        }, GlobWatcher.GLOB_CHECK_INTERVAL);
    }

    private filesTick() {
        for (const file of this.files.keys()) {
            this.checkFile(file);
        }
        this.FilesTimer = setTimeout(() => {
            this.filesTick();
        }, GlobWatcher.FILE_CHECK_INTERVAL);
    }


    private async checkFile(filename: string) {
        const stat = await fs.stat(filename);
        const prevStat = this.files.get(filename);
        if (prevStat) {
            if (stat.mtime.getTime() !== prevStat.mtime.getTime()
                || stat.atime.getTime() !== prevStat.atime.getTime()
                || stat.size !== prevStat.size) {
                //changed file
                this._onChange.fire({
                    filename: filename,
                    pattern: this.Pattern
                });
            }
        } else {
            //new file
            this.files.set(filename, stat);
            this._onChange.fire({
                filename: filename,
                pattern: this.Pattern
            });
        }
    }

    dispose() {
        if (this.GlobTimer) {
            clearTimeout(this.GlobTimer);
        }
        if (this.FilesTimer) {
            clearTimeout(this.FilesTimer);
        }
        this.files.clear();
    }
}