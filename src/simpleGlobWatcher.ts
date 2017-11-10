import * as vscode from "vscode";
import * as fs from "fs";
import * as util from "util";
import * as path from "path";
import * as mm from "micromatch";
import { IGlobWatcher, IGlobWatcherConstructor, GlobChange } from "./globWatcher";
import { stat } from "fs";
import * as config from "./config";

async function statAsync(file: string): Promise<fs.Stats> {

    return new Promise<fs.Stats>((resolve, reject) => {
        fs.stat(file, (err, stats) => {
            if (err) {
                reject(err);
            } else {
                resolve(stats);
            }
        });
    });
}

interface FileInfo {
    readonly fullPath: string;
    readonly stats: fs.Stats;
}

function toMMCompat(x: string): string {
    if (path.sep === "\\") {
        return x.replace(/\\/g, "/");
    } else {
        return x;
    }
}
function myIsMatch(s: string, p: string): boolean {
    return mm.isMatch(toMMCompat(s), p);
}

function lsRec(dirpath: string, errorsHandler?: (err: Error) => void): Promise<FileInfo[]> {
    const onErr = errorsHandler || (() => { });
    return new Promise<FileInfo[]>((resolve, reject) => {
        let pending = 1;
        const acc: FileInfo[] = [];
        function decPending(): void {
            pending--;
            if (pending === 0) {
                resolve(acc);
            }
        }
        function step(p: string) {
            fs.stat(p, (err, stats) => {
                if (err) {
                    onErr(err);
                } else if (stats.isDirectory()) {
                    fs.readdir(p, (errDir, ns) => {
                        if (errDir) {
                            onErr(errDir);
                        } else {
                            const xs = ns.map(n => path.join(p, n));
                            pending += xs.length;
                            for (const x of xs) {
                                step(x);
                            }
                        }

                        decPending();
                    });
                } else {
                    acc.push({
                        fullPath: p,
                        stats: stats,
                    });

                    decPending();
                }
            });

        }

        step(dirpath);
    });
}

function lsPattern(pathGlob: PathGlob, errorsHandler?: (err: Error) => void): Promise<FileInfo[]> {
    const onErr = errorsHandler || (() => { });
    return new Promise<FileInfo[]>((resolve, reject) => {
        let pending = 1;
        const acc: FileInfo[] = [];
        function decPending(): void {
            pending--;
            if (pending === 0) {
                const matches = acc.filter(x => myIsMatch(x.fullPath, pathGlob.fullPattern));
                resolve(matches);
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
                                        if (patternParts) {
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
                    if (!patternParts) {
                        acc.push({
                            fullPath: f,
                            stats: stats,
                        });
                    }
                    decPending();
                }
            });

        }

        // make a copy and reverse to take the first one by poping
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
        fullPattern: parts.join("/"),
    };
}

const defaulOptions: Readonly<config.WatchOptions> = Object.freeze({
    fileCheckInterval: 500,
    fileListInterval: 2000,
});

function copyProps<T>(dest: T, source: Partial<T>): T {
    for (const p of Object.getOwnPropertyNames(source)) {
        const x = (source as any)[p];
        if (x) {
            (dest as any)[p] = x;
        }
    }
    return dest;
}

function getWatchOptionsByPattern(pattern: string): config.WatchOptions {
    // copy
    const opts = Object.assign({}, defaulOptions);

    const ws = config.get("watch");
    const gopts = config.get("options");

    if (gopts) {
        copyProps(opts, gopts);
    }

    if (ws) {
        for (const w of ws) {
            if (typeof w !== "string") {
                if (w.pattern === pattern) {
                    if (w.options) {
                        copyProps(opts, w.options);
                    }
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
                const newStat = await statAsync(this.lastFile.fullPath);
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

        const fis = await lsPattern(this.pathGlob);

        let maxMTime = 0;
        let maxFI: FileInfo | undefined;

        for (const fi of fis) {
            const mt = fi.stats.mtime.getTime();
            if (mt > maxMTime) {
                maxMTime = mt;
                maxFI = fi;
            }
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