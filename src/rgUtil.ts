import * as vscode from "vscode";
import { lsRec } from "./fsUtil";
import { spawn } from "child_process";
import * as path from "path";
import * as fs from "fs-extra";
import { FsWalker, FsWalkerOptions, FsWalkerSubscription } from "./fsWalker";
import { isDevEnv } from "./vscodeUtil";
import { getConfig } from "./config";

export interface FsWalkerOptions {
    readonly basePath: string;
    readonly pattern: string;
    readonly ignorePattern: string;
}

let _rgPath: string | undefined;
export async function checkRgPath(): Promise<boolean> {
    const rgPaths = [
        "node_modules.asar.unpacked/vscode-ripgrep/bin/rg",
        "extensions/search-rg/node_modules/vscode-ripgrep/bin/rg"
    ];

    const configRgPath = getConfig("ripgrepPath");
    if (configRgPath) {
        rgPaths.push(configRgPath);
    }

    for (const rgRelPath of rgPaths) {
        const rgPath = path.join(vscode.env.appRoot, rgRelPath);
        const exists = await fs.pathExists(rgPath);
        if (exists) {
            _rgPath = rgPath;
            return true;
        }
    }

    // fallback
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
        const args: string[] = [
            "--files",
            "--no-ignore",
            "--hidden", // this doesn't seem to work
        ];
        // TODO check if making this optional works
        if (opts.pattern) {
            args.push("--glob");
            args.push(opts.pattern);
        }
        if (opts.ignorePattern) {
            args.push("--glob");
            args.push("!" + opts.ignorePattern);
        }
        const proc = spawn(rgPath, args, { cwd: opts.basePath });
        proc.on("error", e => {
            onError(e);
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
            // ignore??
            if (isDevEnv()) {
                const errMsg = x.toString().trim();
                // tslint:disable-next-line:no-console
                console.info(errMsg);
            }
        });
        proc.on("exit", () => {
            res();
        });
    });
}

function rgInfos(rgPath: string, opts: FsWalkerOptions, sub: FsWalkerSubscription): Promise<void> {
    return new Promise<void>((res) => {
        let pending = 1;
        function checkResolve() {
            if (pending === 0) {
                res();
            }
        }
        rg(rgPath, opts,
            (line) => {
                const fullPath = path.join(opts.basePath, line);
                pending += 1;
                fs.stat(fullPath, (err, stat) => {
                    pending -= 1;
                    if (err) {
                        sub.onError(err);
                    } else {
                        sub.onFile({
                            fullPath: fullPath,
                            stats: stat
                        });
                    }
                    checkResolve();
                });
            },
            sub.onError
        ).then(() => {
            pending -= 1;
            checkResolve();
        }).catch(err => {
            pending -= 1;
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
        const options = this.opts as any;
        options.pattern = options.pattern;
    }
    public walk(sub: FsWalkerSubscription)
        : Promise<void> {
        return rgInfos(this.rgPath, this.opts, sub);
    }
}