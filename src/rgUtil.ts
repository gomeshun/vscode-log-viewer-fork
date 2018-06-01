import * as vscode from "vscode";
import { lsPattern } from "./fsUtil";
import { toPathGlob } from "./mmUtil";
import { spawn } from "child_process";

async function getRgPath(): Promise<string | undefined> {
    let fullPath;
    await lsPattern(toPathGlob("**/rg", { cwd: vscode.env.appRoot }),
        f => {
            fullPath = f.fullPath;
        });
    return fullPath;
}


function rg(rgPath: string, basePath: string, pattern: string): Promise<string[]> {
    return new Promise<string[]>((res, rej) => {
        const matches: string[] = [];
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
                    matches.push(line);
                }
            }
        });
        proc.stderr.on("data", (x) => {
            rej(x.toString());
        });
        proc.on("exit", (code, signal) => {
            res(matches);
        });
    });
}

export async function main() {
    const rgPath = await getRgPath();
    if (!rgPath) {
        throw new Error("rg binary not found");
    }
    // '.' --files -g '**/views/{git,no}*/**/*.json'
    const matches = await rg(rgPath, "/home/berni", "**/views/{git,no}*/**/*.json");
    const k = 1;
}