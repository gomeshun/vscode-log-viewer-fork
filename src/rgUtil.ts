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

let _rgPath: string | undefined | null;

export async function checkRgPath() {
    const err = () => { throw new Error("could not find rg"); };

    if (typeof _rgPath === "string") {
        return;
    }

    if (_rgPath === null) {
        return err();
    }

    _rgPath = await getRgPath();
    if (!_rgPath) {
        _rgPath = null;
        err();
    }
}

export async function rg(basePath: string, pattern: string): Promise<string[]> {
    if (typeof _rgPath !== "string") {
        await checkRgPath();
    }
    return new Promise<string[]>((res, rej) => {
        const matches: string[] = [];
        const proc = spawn(_rgPath!, [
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
    // '.' --files -g '**/views/{git,no}*/**/*.json'
    const matches = await rg("/home/berni", "**/views/{git,no}*/**/*.json");
    const k = 1;
}