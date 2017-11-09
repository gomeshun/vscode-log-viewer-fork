import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import * as mm from "micromatch";
import { IGlobWatcher, IGlobWatcherConstructor, GlobChange } from "./globWatcher";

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
        function step(f: string, curPattern: string | undefined, restPatterns: string[]) {
            fs.stat(f, (err, stats) => {
                if (err) {
                    onErr(err);
                    return;
                }
                if (stats.isDirectory()) {
                    if (curPattern || pathGlob.hasGlobstar) {
                        fs.readdir(f, (errDir, ns) => {
                            if (errDir) {
                                onErr(errDir);
                            } else {
                                const xs = ns
                                    .filter(n => {
                                        if (curPattern) {
                                            return myIsMatch(n, curPattern);
                                        } else {
                                            return true;
                                        }
                                    })
                                    .map(n => path.join(f, n));
                                pending += xs.length;
                                const nextPattern = restPatterns.pop();
                                for (const x of xs) {
                                    step(x, nextPattern, restPatterns);
                                }
                            }
                            decPending();
                        });
                    } else {
                        decPending();
                    }
                } else {
                    if (!curPattern) {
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
        const revPatterns = pathGlob.patterns.slice(0).reverse();
        const firstPattern = revPatterns.pop();
        step(pathGlob.basePath, firstPattern, revPatterns);
    });
}

interface PathGlob {
    readonly basePath: string;
    readonly patterns: ReadonlyArray<string>;
    readonly hasGlobstar: boolean;
    readonly fullPattern: string;
}

function toPathGlob(pattern: string): PathGlob {
    const pathSep = path.sep;
    const parts = pattern.split(pathSep);
    let inBasePath = true;
    const baseParts: string[] = [];
    const patternParts: string[] = [];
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
                patternParts.push(part);
            }
        } else {
            patternParts.push(part);
        }
    }
    return {
        basePath: baseParts.join(pathSep),
        patterns: patternParts,
        hasGlobstar: hasGlobstar,
        fullPattern: parts.join("/"),
    };
}

class SimpleGlobWatcher implements IGlobWatcher {
    public onChange: vscode.Event<GlobChange>;
    public LastFile(): string {
        throw new Error("Method not implemented.");
    }
    public startWatch(): Promise<void> {
        throw new Error("Method not implemented.");
    }
    public dispose() {
        throw new Error("Method not implemented.");
    }
}

export const SimpleGlobWatcherConstructable: IGlobWatcherConstructor = SimpleGlobWatcher;