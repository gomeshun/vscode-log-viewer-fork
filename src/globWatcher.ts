// tslint:disable:no-console
import * as vscode from "vscode";
import * as fse from "fs-extra";
import * as path from "path";
import * as config from "./config";
import { FileInfo, MyWalker } from "./fsUtil";
import { toPathMatcher } from "./mmUtil";
import { Watch } from "./logUri";
import { FsWalker } from "./fsWalker";
import { RgWalker, rgPathFound } from "./rgUtil";
import { isDevEnv } from "./vscodeUtil";
import { parsePattern } from "./pathPattern";

export interface GlobChange {
    readonly filename: string | undefined;
}

export interface IGlobWatcherConstructor {
    new(watch: Watch): IGlobWatcher;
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

function getEffectiveWatchOptions(watch: Watch): config.WatchOptions {
    // copy
    const resultOpts = Object.assign({}, defaulOptions);

    const watches = config.getWatches();
    const globalOpts = config.getConfig("options");

    if (globalOpts) {
        Object.assign(resultOpts, globalOpts);
    }

    const watchFromCfg = watches[watch.index];
    if (watchFromCfg) {
        Object.assign(resultOpts, watchFromCfg.options);
    }

    return resultOpts;
}

function getWatchWorkingDir(watch: Watch): string | undefined {
    if (vscode.workspace.workspaceFolders
        && vscode.workspace.workspaceFolders.length) {
        let workspaceFolder = vscode.workspace.workspaceFolders[0];
        if (watch.workspaceName) {
            const wf = vscode.workspace.workspaceFolders.find(x => x.name === watch.workspaceName);
            if (wf) {
                workspaceFolder = wf;
            }
        }
        if (workspaceFolder) {
            return workspaceFolder.uri.fsPath;
        }
    }
}

function getWalker(watch: Watch, ignorePattern: string | undefined): FsWalker {

    const cwd = getWatchWorkingDir(watch);
    const useRg = config.getConfig("useRipgrep");
    if (useRg && rgPathFound()) {
        const pat = parsePattern(watch.pattern);
        let basePath = pat.basePath;
        if (cwd && !path.isAbsolute(basePath)) {
            basePath = path.join(cwd, basePath);
        }
        return new RgWalker({
            basePath: basePath,
            pattern: pat.pattern,
            ignorePattern: ignorePattern
        });
    } else {
        const pathMatcher = toPathMatcher(watch.pattern, {
            cwd: cwd,
            nameIgnorePattern: ignorePattern,
        });
        return new MyWalker(pathMatcher);
    }
}

class SimpleGlobWatcher implements IGlobWatcher {

    private readonly options: config.WatchOptions;
    private readonly walker: FsWalker;

    private readonly pattern: string;

    private fileTimer: NodeJS.Timer | undefined;
    private globTimer: NodeJS.Timer | undefined;

    private readonly _onChange = new vscode.EventEmitter<GlobChange>();

    private lastFile: FileInfo | undefined;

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

    constructor(watch: Watch) {
        this.pattern = watch.pattern;

        this.options = getEffectiveWatchOptions(watch);
        this.walker = getWalker(watch, this.options.ignorePattern);
    }

    public async startWatch() {
        this.fileTick();
        await this.globTick();
    }

    private fileTick = async () => {
        if (this.lastFile) {
            try {
                const newStat = await fse.stat(this.lastFile.fullPath);
                if (newStat.mtime.getTime() !== this.lastFile.stats.mtime.getTime()
                    || newStat.size !== this.lastFile.stats.size) {
                    this._onChange.fire({
                        filename: this.lastFile.fullPath,
                    });
                }
            } catch (err) {
                console.error(err);
                this.lastFile = undefined;
                this._onChange.fire({
                    filename: undefined,
                });
            }
        }

        this.fileTimer = setTimeout(this.fileTick, this.options.fileCheckInterval);
    }

    private onError = (err: Error) => {
        if (isDevEnv()) {
            console.error(err);
        }
    }

    private globTick = async () => {

        let maxMTime = 0;
        let maxFI: FileInfo | undefined;

        if (isDevEnv()) {
            console.time(this.pattern);
        }
        await this.walker.walk({
            onFile: (fi) => {
                const mt = fi.stats.mtime.getTime();
                if (mt > maxMTime) {
                    maxMTime = mt;
                    maxFI = fi;
                }
            },
            onError: this.onError
        });
        if (isDevEnv()) {
            console.timeEnd(this.pattern);
        }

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
                    filename: maxFI.fullPath,
                });
            }
        } else {
            if (this.lastFile) {
                this.lastFile = undefined;
                this._onChange.fire({
                    filename: undefined,
                });
            }
        }

        this.globTimer = setTimeout(this.globTick, this.options.fileListInterval);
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