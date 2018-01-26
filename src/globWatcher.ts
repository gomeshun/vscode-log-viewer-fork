import * as vscode from "vscode";
import * as fse from "fs-extra";
import * as config from "./config";
import { FileInfo, lsPattern } from "./fsUtil";
import { PathGlob, toPathGlob } from "./mmUtil";
import { Watch } from "./logUri";

export interface GlobChange {
    readonly filename: string;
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
    const globalOpts = config.get("options");

    if (globalOpts) {
        Object.assign(resultOpts, globalOpts);
    }

    const watchFromCfg = watches[watch.index];
    if (watchFromCfg) {
        Object.assign(resultOpts, watchFromCfg.options);
    }

    return resultOpts;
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

    constructor(watch: Watch) {
        this.options = getEffectiveWatchOptions(watch);
        let workspacePath: string | undefined;
        if (vscode.workspace.workspaceFolders) {
            const rootWorkspace = vscode.workspace.workspaceFolders[0];
            if (rootWorkspace) {
                workspacePath = rootWorkspace.uri.fsPath;
            }
        }
        this.pathGlob = toPathGlob(watch.pattern, {
            cwd: workspacePath,
            nameIgnorePattern: this.options.ignorePattern,
        });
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
                        filename: this.lastFile.fullPath,
                    });
                }
            } catch (err) {
                // tslint:disable-next-line:no-console
                console.error(err);
                const file = this.lastFile.fullPath;
                this.lastFile = null;
                this._onChange.fire({
                    filename: file,
                });
            }
        }

        this.fileTimer = setTimeout(() => this.fileTick(), this.options.fileCheckInterval);
    }

    private async globTick() {

        let maxMTime = 0;
        let maxFI: FileInfo | undefined;

        await lsPattern(this.pathGlob, (fi) => {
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
                    filename: maxFI.fullPath,
                });
            }
        } else {
            if (this.lastFile) {
                const file = this.lastFile.fullPath;
                this.lastFile = null;
                this._onChange.fire({
                    filename: file,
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