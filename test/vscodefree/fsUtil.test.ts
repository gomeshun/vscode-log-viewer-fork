import * as assert from "assert";
import * as path from "path";
import { delay } from "../../src/util";
import { lsRec } from "../../src/fsUtil";
import { toPathMatcher } from "../../src/mmUtil";
import { myWalkerFun, getNodeModulesDir } from "./testUtil";
import { FsWalkerSubscription } from "../../src/fsWalker";

async function assertTerminates<T>(promise: Promise<T>, timeout?: number, message?: string): Promise<T> {
    let completed = false;
    promise.then(() => completed = true);
    const res = await Promise.race([promise, delay(timeout || 10)]);
    assert(completed, message || "didn't complete in time");
    return res as T;
}

suite("lsPattern", () => {
    test("terminates on invalid path", async () => {
        const noOpSub: FsWalkerSubscription = {
            onFile: (fi) => {
                assert.fail(fi.fullPath);
            },
            onError: () => { }
        };
        await assertTerminates(myWalkerFun("/notexisting/path").walk(noOpSub));
    });

    test("node_modules/**/*.d.ts", async () => {
        const nodeModulesDir = getNodeModulesDir();

        // find expected files with lsRec
        const expectedFiles: string[] = [];

        const lsRecPromise = lsRec(nodeModulesDir,
            (fi) => {
                if (/\.d\.ts$/.test(fi.fullPath)) {
                    expectedFiles.push(fi.fullPath);
                }
            },
            (err) => {
                // assert.fail(err.toString());
            });

        // find files with lsPattern
        const pattern = path.join(nodeModulesDir, "**", "*.d.ts");

        const foundFiles: string[] = [];

        const lsPatternPromise = myWalkerFun(pattern).walk({
            onFile: (fi) => {
                foundFiles.push(fi.fullPath);
            },
            onError: (err) => {
                // assert.fail(err.toString()); TODO?
            }
        });

        await assertTerminates(lsPatternPromise, 500, "lsPatternPromise < 500ms");
        await assertTerminates(lsRecPromise, 500, "lsRecPromise < 500ms");

        assert(foundFiles.length);

        assert.deepStrictEqual(foundFiles.sort(), expectedFiles.sort());
    });
});

suite("lsRec", () => {
    test("terminates on invalid path", async () => {
        await assertTerminates(lsRec("/notexisting/path", () => { }));
    });
});