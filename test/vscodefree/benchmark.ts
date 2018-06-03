// tslint:disable:no-console
import * as assert from "assert";
import * as path from "path";
import { delay } from "../../src/util";
import { lsPattern, lsRec } from "../../src/fsUtil";
import { toPathMatcher, PathMatcher, myIsMatch } from "../../src/mmUtil";
import { performance } from "perf_hooks";
import * as mm from "micromatch";

async function bench(fn: (() => Promise<void>)) {
    const nWarm = 5;
    for (let i = 0; i < nWarm; i++) {
        await fn();
    }
    const n = 10;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
        await fn();
    }
    const t1 = performance.now();
    console.log(`${(t1 - t0) / n} ms/op`);
}

async function main() {
    const nodeModulesDir = path.resolve(__dirname, "..", "..", "..", "node_modules");
    // const pattern = path.join(nodeModulesDir, "!(@types)", "**", "*.d.ts");
    const pattern = path.join(nodeModulesDir, "*", "dist", "**", "*");
    const pg = toPathMatcher(pattern);

    const res: string[] = [];

    console.log("lsRec + matcher");
    const mcher = mm.matcher(pattern);
    await bench(async () => {
        res.splice(0);
        await lsRec(nodeModulesDir, f => {
            if (mcher(f.fullPath)) {
                res.push(f.fullPath);
            }
        }, console.error);
    });
    console.log(res.length);

    console.log("lsPattern");
    await bench(async () => {
        res.splice(0);
        await lsPattern(pg, f => {
            res.push(f.fullPath);
        }, console.error);
    });
    console.log(res.length);

    // const matcher = mm.matcher(pattern);
    // res.splice(0);
    // await lsRec("/home/berni", f => {
    //     res.push(f.fullPath);
    // }, console.error);
    // console.log(res.length);

    // await bench(async () => {
    //     res.splice(0);
    //     await lsPattern(pg, undefined, f => {
    //         res.push(f.fullPath);
    //     }, console.error);
    // });
    // console.log(res.length);
}
main();