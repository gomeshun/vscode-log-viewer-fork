import { parsePattern } from "../src/common/pathPattern";
import { RgWalker } from "../src/vscode/rgUtil";
import type { FsWalkerFun } from "./vscodefree/testUtil";

export const rgWalkerFun: FsWalkerFun = pattern => {
    const pat = parsePattern(pattern);
    return new RgWalker({
        basePath: pat.basePath,
        pattern: pat.pattern,
    });
};
