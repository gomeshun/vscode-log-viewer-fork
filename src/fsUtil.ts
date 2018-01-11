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
        function step(fullPath: string, patternParts: PatternParts | undefined) {
            fs.stat(fullPath, (err, stats) => {
                if (err) {
                    onErr(err);
                    decPending();
                    return;
                }

                if (stats.isDirectory()) {
                    if (patternParts || pathGlob.hasGlobstar) {
                        fs.readdir(fullPath, (errDir, names) => {
                            if (errDir) {
                                onErr(errDir);
                            } else {
                                const restParts = patternParts && patternParts.tail;
                                for (const name of names) {
                                    let keep: boolean;
                                    if (ignorePattern && myIsMatch(name, ignorePattern)) {
                                        keep = false;
                                    } else if (patternParts) {
                                        keep = myIsMatch(name, patternParts.head);
                                    } else {
                                        keep = true;
                                    }

                                    if (keep) {
                                        pending += 1;
                                        const subPath = path.join(fullPath, name);
                                        step(subPath, restParts);
                                    }
                                }
                            }
                            decPending();
                        });
                    } else {
                        decPending();
                    }
                } else {
                    if (!patternParts && myIsMatch(fullPath, pathGlob.fullPattern)) {
                        onFile({
                            fullPath: fullPath,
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