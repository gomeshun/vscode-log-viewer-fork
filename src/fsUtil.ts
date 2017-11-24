import * as fs from "fs";
import * as path from "path";
import { PathGlob, PatternParts, myIsMatch } from "./mmUtil";

export interface FileInfo {
    readonly fullPath: string;
    readonly stats: fs.Stats;
}
export function lsRec(dirpath: string, errorsHandler?: (err: Error) => void): Promise<FileInfo[]> {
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
                    decPending();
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

export function lsPattern(
    pathGlob: PathGlob,
    ignorePattern: string | undefined,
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
        function step(f: string, patternParts: PatternParts | undefined) {
            fs.stat(f, (err, stats) => {
                if (err) {
                    onErr(err);
                    decPending();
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