import * as fs from "fs";
import * as path from "path";
import { PathGlob, PatternParts, myIsMatch } from "./mmUtil";

export interface FileInfo {
    readonly fullPath: string;
    readonly stats: fs.Stats;
}
export function lsRec(
    dirpath: string,
    onFile: (fi: FileInfo) => void,
    errorsHandler?: (err: Error) => void,
): Promise<void> {
    const onErr = errorsHandler || (() => { });
    return new Promise<void>((resolve, reject) => {

        let pending = 1;

        function decPending(): void {
            pending--;
            if (pending === 0) {
                resolve();
            }
        }

        const onStats = (p: string) => (err: NodeJS.ErrnoException, stats: fs.Stats) => {
            if (err) {
                onErr(err);
                decPending();
            } else if (stats.isDirectory()) {
                fs.readdir(p, onReaddir(p));
            } else {
                onFile({
                    fullPath: p,
                    stats: stats,
                });
                decPending();
            }
        };

        const onReaddir = (p: string) => (err: NodeJS.ErrnoException, ns: string[]) => {
            if (err) {
                onErr(err);
            } else {
                const xs = ns.map(n => path.join(p, n));
                pending += xs.length;
                for (const x of xs) {
                    step(x);
                }
            }

            decPending();
        };

        function step(p: string) {
            fs.stat(p, onStats(p));
        }

        step(dirpath);
    });
}

export function lsPattern(
    pathGlob: PathGlob,
    dirnameIgnorePattern: string | undefined,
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

        const onStats = (fullPath: string, patternParts: PatternParts | undefined) =>
            (err: NodeJS.ErrnoException, stats: fs.Stats) => {
                if (err) {
                    onErr(err);
                    decPending();
                    return;
                }

                if (stats.isDirectory()) {
                    if (patternParts || pathGlob.hasGlobstar) {
                        fs.readdir(fullPath, onReaddir(fullPath, patternParts));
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
            };

        const onReaddir = (fullPath: string, patternParts: PatternParts | undefined) =>
            (err: NodeJS.ErrnoException, names: string[]) => {
                if (err) {
                    onErr(err);
                } else {
                    const restParts = patternParts && patternParts.tail;
                    for (const name of names) {
                        let keep: boolean;
                        if (dirnameIgnorePattern && myIsMatch(name, dirnameIgnorePattern)) {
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
            };

        function step(fullPath: string, patternParts: PatternParts | undefined) {
            fs.stat(fullPath, onStats(fullPath, patternParts));
        }

        step(pathGlob.basePath, pathGlob.patterns);
    });
}