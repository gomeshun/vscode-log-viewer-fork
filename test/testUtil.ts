import { RgWalker } from "../src/rgUtil";
import { FsWalkerFun } from "./vscodefree/testUtil";
import { parsePattern } from "../src/pathPattern";

export const rgWalkerFun: FsWalkerFun = (pattern) => {
    const pat = parsePattern(pattern);
    return new RgWalker({
        basePath: pat.basePath,
        pattern: pat.pattern,
    });
};