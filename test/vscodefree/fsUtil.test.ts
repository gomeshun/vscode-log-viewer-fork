import assert = require("assert");
import * as path from "path";
import { lsRec } from "../../src/common/fsUtil";
import { myWalkerFun, getNodeModulesDir, testsInit } from "./testUtil";
import { FsWalkerSubscription } from "../../src/common/fsWalker";

testsInit();

async function assertTerminates<T>(promise: Promise<T>, timeout?: number, message?: string): Promise<T> {
    return new Promise<T>((res, rej) => {
        const timeoutHandle = setTimeout(() => {
            rej(message ?? "didn't complete in time");
        }, timeout ?? 250);
        promise
            .then(x => {
                clearTimeout(timeoutHandle);
                res(x);
            })
            .catch(e => {
                clearTimeout(timeoutHandle);
                rej(e);
            });
    });
}

suite("lsPattern", () => {
    test("terminates on invalid path", async () => {
        const noOpSub: FsWalkerSubscription = {
            onFile: fi => {
                assert.fail(fi.fullPath);
            },
            onError: () => {},
        };
        await assertTerminates(myWalkerFun("/notexisting/path").walk(noOpSub));
    });

    test("node_modules/**/*.d.ts", async () => {
        const nodeModulesDir = getNodeModulesDir();

        // find expected files with lsRec
        const expectedFiles: string[] = [];

        const lsRecPromise = lsRec(
            nodeModulesDir,
            fi => {
                if (fi.fullPath.endsWith(".d.ts")) {
                    expectedFiles.push(fi.fullPath);
                }
            },
            _err => {
                // assert.fail(err.toString());
            },
        );

        // find files with lsPattern
        const pattern = path.join(nodeModulesDir, "**", "*.d.ts");

        const foundFiles: string[] = [];

        const lsPatternPromise = myWalkerFun(pattern).walk({
            onFile: fi => {
                foundFiles.push(fi.fullPath);
            },
            onError: _err => {
                // assert.fail(err.toString()); TODO?
            },
        });

        await assertTerminates(lsPatternPromise, 10_000, "lsPatternPromise < 10_000ms");
        await assertTerminates(lsRecPromise, 10_000, "lsRecPromise < 10_000ms");

        assert(foundFiles.length);

        assert.deepStrictEqual(foundFiles.sort(), expectedFiles.sort());
    });
});

suite("lsRec", () => {
    test("terminates on invalid path", async () => {
        await assertTerminates(lsRec("/notexisting/path", () => {}));
    });
});
