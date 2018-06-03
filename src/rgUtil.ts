import * as vscode from "vscode";
import { lsRec, FileInfo } from "./fsUtil";
import { spawn } from "child_process";
import * as path from "path";
import * as fs from "fs";

async function getRgPath(): Promise<string | undefined> {
    let fullPath;
    await lsRec(vscode.env.appRoot,
        f => {
            if (path.basename(f.fullPath) === "rg") {
                fullPath = f.fullPath;
            }
        });
    return fullPath;
}

function rg(rgPath: string, basePath: string, pattern: string, online: (line: string) => void): Promise<void> {
    return new Promise<void>((res, rej) => {
        const proc = spawn(rgPath, [
            basePath,
            "--files",
            "-g",
            pattern
        ]);
        proc.on("error", rej);
        proc.stdout.on("data", (x) => {
            const lines = x.toString().split(/\r?\n/);
            for (const line of lines) {
                if (line) {
                    online(line);
                }
            }
        });
        proc.stderr.on("data", (x) => {
            rej(x.toString());
        });
        proc.on("exit", (code, signal) => {
            res();
        });
    });
}

function rgInfos(
    rgPath: string, basePath: string, pattern: string,
    onfile: (fi: FileInfo) => void)
    : Promise<void> {

    return new Promise<void>((res, rej) => {
        let pending = 0;
        let rejected = false;
        let done = false;
        function checkResolve() {
            if (rejected || !done) {
                return;
            }
            if (pending === 0) {
                res();
            }
        }
        rg(rgPath, basePath, pattern, (line) => {
            pending += 1;
            fs.stat(line, (err, stat) => {
                pending -= 1;
                if (err) {
                    rejected = true;
                    rej(err);
                } else {
                    onfile({
                        fullPath: line,
                        stats: stat
                    });
                    checkResolve();
                }
            });
        }).then(() => {
            done = true;
            checkResolve();
        });
    });
}

export async function main() {
    const rgPath = await getRgPath();
    if (!rgPath) {
        throw new Error("rg binary not found");
    }
    // '.' --files -g '**/views/{git,no}*/**/*.json'
    const matches: FileInfo[] = [];
    await rgInfos(rgPath, "/home/berni", "**/views/{git,no}*/**/*.json", x => matches.push(x));
    const k = 1;
}
