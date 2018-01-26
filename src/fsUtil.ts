import * as fs from "fs";
import { join } from "path";
import { PathGlob, PatternParts, myIsMatch, myMatcher } from "./mmUtil";

export interface FileInfo {
    readonly fullPath: string;
    readonly stats: fs.Stats;
}
export function lsRec(
    dirpath: string,
    onFile: (fi: FileInfo) => void,
    onError?: (err: NodeJS.ErrnoException) => void,
): Promise<void> {
    const onErr = onError || (() => { });
    return new Promise<void>((resolve, reject) => {

        let pending = 1;

        function decPending(): void {
            pending--;
            if (pending === 0) {
                resolve();
            }
        }

        const onStats = (path: string) => (err: NodeJS.ErrnoException, stats: fs.Stats) => {
            if (err) {
                onErr(err);
                decPending();
            } else if (stats.isDirectory()) {
                fs.readdir(path, onReaddir(path));
            } else {
                onFile({
                    fullPath: path,
                    stats: stats,
                });
                decPending();
            }
        };

        const onReaddir = (path: string) => (err: NodeJS.ErrnoException, names: string[]) => {
            if (err) {
                onErr(err);
            } else {
                pending += names.length;
                for (const name of names) {
                    step(join(path, name));
                }
            }

            decPending();
        };

        function step(path: string) {
            fs.stat(path, onStats(path));
        }

        step(dirpath);
    });
}

export function lsPattern(
    pathGlob: PathGlob,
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

        const onStats = (path: string, patternParts: PatternParts | undefined) =>
            (err: NodeJS.ErrnoException, stats: fs.Stats) => {
                if (err) {
                    onErr(err);
                    decPending();
                    return;
                }

                if (stats.isDirectory()) {
                    if (patternParts || pathGlob.hasGlobstar) {
                        fs.readdir(path, onReaddir(path, patternParts));
                    } else {
                        decPending();
                    }
                } else {
                    if (!patternParts && pathGlob.fullPathMatcher(path)) {
                        onFile({
                            fullPath: path,
                            stats: stats,
                        });
                    }
                    decPending();
                }
            };

        const onReaddir = (path: string, patternParts: PatternParts | undefined) =>
            (err: NodeJS.ErrnoException, names: string[]) => {
                if (err) {
                    onErr(err);
                } else {
                    const restParts = patternParts && patternParts.tail;
                    for (const name of names) {
                        let keep: boolean;
                        if (pathGlob.nameIgnoreMatcher(name)) {
                            keep = false;
                        } else if (patternParts) {
                            keep = myIsMatch(name, patternParts.head);
                        } else {
                            keep = true;
                        }

                        if (keep) {
                            pending += 1;
                            const subPath = join(path, name);
                            step(subPath, restParts);
                        }
                    }
                }
                decPending();
            };

        function step(path: string, patternParts: PatternParts | undefined) {
            fs.stat(path, onStats(path, patternParts));
        }

        step(pathGlob.basePath, pathGlob.patterns);
    });
}
