import * as path from "path";
import * as vscode from "vscode";
import { lsPattern } from "../common/fsUtil";
import type { FsWalker, FsWalkerOptions, FsWalkerSubscription } from "../common/fsWalker";
import { toPathMatcher } from "../common/mmUtil";
import { rgInfos } from "../common/rgUtil";

let _rgPath: string | undefined;
export async function checkRgPath(): Promise<boolean> {
    let res = false;
    const pathMatcher = toPathMatcher(path.join(vscode.env.appRoot, "**", "rg?(.exe)"));
    await lsPattern(pathMatcher, f => {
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

export class RgWalker implements FsWalker {
    public readonly rgPath: string;
    constructor(private readonly opts: FsWalkerOptions) {
        if (!_rgPath) {
            throw new Error("Couldn't find rg");
        } else {
            this.rgPath = _rgPath;
        }
    }
    public walk(sub: FsWalkerSubscription): Promise<void> {
        return rgInfos(this.rgPath, this.opts, sub);
    }
}
