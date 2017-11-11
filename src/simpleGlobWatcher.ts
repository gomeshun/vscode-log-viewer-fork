import * as vscode from "vscode";
import * as fs from "fs";
import * as fse from "fs-extra";
import * as path from "path";
import * as mm from "micromatch";
import { IGlobWatcher, IGlobWatcherConstructor, GlobChange } from "./globWatcher";
import * as config from "./config";
import { FileInfo } from "./fsUtil";
import { type } from "os";

function myIsMatch(str: string, pattern: string): boolean {
    if (path.sep === "\\") {
        //micromatch doesn't work properly with "\" as directory separator
        //replace with "/" for matching
        str = str.replace(/\\/g, "/");
    }
    return mm.isMatch(str, pattern);
}

function lsPattern(
    pathGlob: PathGlob,
    ignorePattern: string,
    onFile: (fi: FileInfo) => void,
    onError?: (err: NodeJS.ErrnoException) => void)
    : Promise<void> {

    const onErr = onError || (() => { });
    return new Promise<void>((resolve, reject) => {
        let pending = 1;
        function decPending(): void {
            pending--;
            if (pending === 0) {
                resolve();
            }
        }
        function step(f: string, patternParts: PatternParts) {
            fs.stat(f, (err, stats) => {
                if (err) {
                    onErr(err);
                    return;
                }
                if (stats.isDirectory()) {
                    if (patternParts || pathGlob.hasGlobstar) {
                        fs.readdir(f, (errDir, ns) => {
                            if (errDir) {
                                onErr(errDir);
                            } else {
                                const xs = ns
                                    .filter(n => {
                                        if (ignorePattern && myIsMatch(n, ignorePattern)) {
                                            return false;
                                        } else if (patternParts) {
                                            return myIsMatch(n, patternParts.head);
                                        } else {
                                            return true;
                                        }
                                    })
                                    .map(n => path.join(f, n));
                                pending += xs.length;
                                const restParts = patternParts && patternParts.tail;
                                for (const x of xs) {
                                    step(x, restParts);
                                }
                            }
                            decPending();
                        });
                    } else {
                        decPending();
                    }
                } else {
                    if (!patternParts && myIsMatch(f, pathGlob.fullPattern)) {
                        onFile({
                            fullPath: f,
                            stats: stats,
                        });
                    }
                    decPending();
                }
            });

        }

        step(pathGlob.basePath, pathGlob.patterns);
    });
}

interface PatternPart {
    readonly head: string;
    readonly tail: PatternParts;
}
type PatternParts = PatternPart | undefined;

interface PathGlob {
    readonly basePath: string;
    readonly patterns: PatternParts;
    readonly hasGlobstar: boolean;
    readonly fullPattern: string;
}

function toPathGlob(pattern: string): PathGlob {
    const pathSep = path.sep;
    const parts = pattern.split(pathSep);
    let inBasePath = true;
    const baseParts: string[] = [];
    let patternParts: PatternParts;
    const basePathOkNodes = ["bos", "eos", "text", "escape"];
    let hasGlobstar = false;
    for (const part of parts) {
        const ast = mm.parse(part);
        if (ast.nodes.some(n => n.type === "globstar")) {
            hasGlobstar = true;
            break;
        } else if (inBasePath) {
            if (ast.nodes.every(n => basePathOkNodes.indexOf(n.type) > -1)) {
                baseParts.push(part);
            } else {
                inBasePath = false;
                patternParts = {
                    head: part,
                    tail: patternParts,
                };
            }
        } else {
            patternParts = {
                head: part,
                tail: patternParts,
            };
        }
    }
    return {
        basePath: baseParts.join(pathSep),
        patterns: patternParts,
        hasGlobstar: hasGlobstar,
        //use "/" as dir separator for pattern
        //because "\" won't work properly with micromatch
        fullPattern: parts.join("/"),
    };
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
                const mtime = newStat.mtime.getTime();
                if (mtime !== this.lastFile.stats.mtime.getTime()) {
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
        });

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