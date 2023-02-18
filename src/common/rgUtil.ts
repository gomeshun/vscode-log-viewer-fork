import { spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { getInstace } from "./container";
import type { FsWalkerOptions, FsWalkerSubscription } from "./fsWalker";
import { isDevEnv } from "./util";

export function rg(
    rgPath: string,
    opts: FsWalkerOptions,
    onLine: (line: string) => void,
    onError: (err: Error) => void,
): Promise<void> {
    return new Promise<void>(res => {
        const args: string[] = ["--files", "--no-ignore", "--hidden", "--follow"];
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
        let prevLastLine = "";
        proc.stdout.on("data", (x: Buffer) => {
            const lines = x.toString().split(/\r?\n/);
            onLine(prevLastLine + lines[0]);
            for (let i = 1; i < lines.length - 1; i++) {
                onLine(lines[i]);
            }
            prevLastLine = lines[lines.length - 1];
        });
        proc.stderr.on("data", (x: Buffer) => {
            // ignore??
            if (isDevEnv()) {
                const errMsg = x.toString().trim();
                getInstace("logger").error(errMsg);
            }
        });
        proc.on("exit", () => {
            if (prevLastLine) {
                onLine(prevLastLine);
            }
            res();
        });
    });
}

export function rgInfos(rgPath: string, opts: FsWalkerOptions, sub: FsWalkerSubscription): Promise<void> {
    return new Promise<void>(res => {
        let pending = 1;
        function checkResolve() {
            if (pending === 0) {
                res();
            }
        }
        rg(
            rgPath,
            opts,
            line => {
                const fullPath = path.join(opts.basePath, line);
                pending += 1;
                fs.stat(fullPath, (err, stat) => {
                    pending -= 1;
                    if (err) {
                        sub.onError(err);
                    } else {
                        sub.onFile({
                            fullPath: fullPath,
                            stats: stat,
                        });
                    }
                    checkResolve();
                });
            },
            sub.onError,
        )
            .then(() => {
                pending -= 1;
                checkResolve();
            })
            .catch(err => {
                pending -= 1;
                sub.onError(err as Error);
                checkResolve();
            });
    });
}
