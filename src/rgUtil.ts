import * as vscode from "vscode";
import { lsRec } from "./fsUtil";
import { spawn } from "child_process";
import * as path from "path";
import * as fs from "fs";
import { FsWalker, FsWalkerOptions, FsWalkerSubscription } from "./fsWalker";

export interface FsWalkerOptions {
    readonly basePath: string;
    readonly pattern: string;
    readonly ignorePattern: string;
}

let _rgPath: string | undefined;
export async function checkRgPath(): Promise<boolean> {
    let res = false;
    await lsRec(vscode.env.appRoot,
        f => {
            const name = path.basename(f.fullPath);
            if (name === "rg" || name === "rg.exe") {
                _rgPath = f.fullPath;
                res = true;
            }
        });
    return res;
}

export function rgPathFound(): boolean {
    return typeof _rgPath === "string";
}

function rg(
    rgPath: string, opts: FsWalkerOptions,
    onLine: (line: string) => void,
    onError: (err: Error) => void
): Promise<void> {
    return new Promise<void>((res, rej) => {
        const args = [
            opts.basePath,
            "--no-ignore",
            "--files",
            "--glob",
            opts.pattern
        ];
        if (opts.ignorePattern) {
            args.push("--glob");
            args.push("!" + opts.ignorePattern);
        }
        const proc = spawn(rgPath, args);
        proc.on("error", e => {
            const k = 1;
            rej(e);
        });
        proc.stdout.on("data", (x) => {
            const lines = x.toString().split(/\r?\n/);
            for (const line of lines) {
                if (line) {
                    onLine(line);
                }
            }
        });
        proc.stderr.on("data", (x) => {
            const errMsg = x.toString();
            onError(new Error(errMsg));
        });
        proc.on("exit", () => {
            res();
        });
    });
}

function rgInfos(rgPath: string, opts: FsWalkerOptions, sub: FsWalkerSubscription): Promise<void> {
    return new Promise<void>((res) => {
        let pending = 0;
        function checkResolve() {
            if (pending === 0) {
                res();
            }
        }
        rg(rgPath, opts,
            (line) => {
                pending += 1;
                fs.stat(line, (err, stat) => {
                    pending -= 1;
                    if (err) {
                        sub.onError(err);
                    } else {
                        sub.onFile({
                            fullPath: line,
                            stats: stat
                        });
                    }
                    checkResolve();
                });
            },
            sub.onError
        ).then(() => {
            checkResolve();
        }).catch(err => {
            sub.onError(err);
            checkResolve();
        });
    });
}

export class RgWalker implements FsWalker {
    public readonly rgPath: string;
    constructor(private readonly opts: FsWalkerOptions) {
        if (!_rgPath) {
            throw new Error("Couldn't find rg");
        } else {
            this.rgPath = _rgPath;
        }
    }
    public walk(sub: FsWalkerSubscription)
        : Promise<void> {
        return rgInfos(this.rgPath, this.opts, sub);
    }
}