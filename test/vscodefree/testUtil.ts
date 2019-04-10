import { FsWalker } from "../../src/fsWalker";
import { toPathMatcher } from "../../src/mmUtil";
import { MyWalker } from "../../src/fsUtil";
import * as path from "path";
import { ConfigTypeMap, IConfigService } from "../../src/config";
import { setMock } from "../requireMock";
import { WorkspaceFolder } from "vscode";
import { registerService } from "../../src/container";

export type FsWalkerFun = (pattern: string) => FsWalker;

export const myWalkerFun: FsWalkerFun = (pattern) => {
    const pm = toPathMatcher(pattern);
    return new MyWalker(pm);
};

export function getNodeModulesDir() {
    return path.resolve(__dirname, "..", "..", "..", "node_modules");
}

let _config: Partial<ConfigTypeMap> = {};

export function init() {
    registerService("config", {
        get(k: keyof ConfigTypeMap) {
            return _config[k];
        },
        getEffectiveWatchOptions(id: number) {
            throw new Error("Not implemented");
        },
        getWatches() {
            return [];
        }
    });
}

export function testSetConfiguration(config: Partial<ConfigTypeMap>) {
    _config = config;
}

export function testSetPathSep(sep: typeof path.sep) {
    setMock("path", {
        get sep() {
            return sep;
        }
    });
}

export function testSetWorkspaceFolders(workspaceFolders: WorkspaceFolder[] | undefined) {
    setMock("vscode", {
        workspace: {
            workspaceFolders: workspaceFolders
        }
    });
}