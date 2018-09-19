import { FsWalker } from "../../src/fsWalker";
import { toPathMatcher } from "../../src/mmUtil";
import { MyWalker } from "../../src/fsUtil";
import * as path from "path";
import { ConfigTypeMap } from "../../src/config";
import { setMock } from "../requireMock";
import { WorkspaceFolder } from "vscode";

export type FsWalkerFun = (pattern: string) => FsWalker;

export const myWalkerFun: FsWalkerFun = (pattern) => {
    const pm = toPathMatcher(pattern);
    return new MyWalker(pm);
};

export function getNodeModulesDir() {
    return path.resolve(__dirname, "..", "..", "..", "node_modules");
}

export function testSetConfiguration(config: Partial<ConfigTypeMap>) {
    setMock("vscode", {
        workspace: {
            getConfiguration(_section: string) {
                return {
                    get(section: string) {
                        return (config as any)[section];
                    }
                };
            }
        }
    });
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