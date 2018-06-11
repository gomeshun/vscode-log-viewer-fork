import { FsWalker } from "../../src/fsWalker";
import { toPathMatcher } from "../../src/mmUtil";
import { MyWalker } from "../../src/fsUtil";
import * as path from "path";

export type FsWalkerFun = (pattern: string) => FsWalker;

export const myWalkerFun: FsWalkerFun = (pattern) => {
    const pm = toPathMatcher(pattern);
    return new MyWalker(pm);
};

export function getNodeModulesDir() {
    return path.resolve(__dirname, "..", "..", "..", "node_modules");
}