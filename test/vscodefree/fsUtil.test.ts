import * as assert from "assert";
import * as path from "path";
import { delay } from "../../src/util";
import { lsPattern, lsRec } from "../../src/fsUtil";
import { toPathGlob } from "../../src/mmUtil";

async function assertTerminates<T>(promise: Promise<T>, timeout?: number, message?: string): Promise<void> {
    let completed = false;
    promise.then(() => completed = true);
    await Promise.race([promise, delay(timeout || 10)]);
    assert(completed, message || "didn't complete in time");
}

suite("lsPattern", () => {
    test("terminates on invalid path", async () => {
        const pg = toPathGlob("/notexisting/path");
        await assertTerminates(lsPattern(pg, undefined, (fi) => { }, (err) => { }));
    });

    test("node_modules/**/*.d.ts", async () => {
        const nodeModulesDir = path.resolve(__dirname, "..", "..", "..", "node_modules");
        const pattern = path.join(nodeModulesDir, "**", "*.d.ts");
        const pg = toPathGlob(pattern);

        let nFound = 0;

        const lsPatternPromise = lsPattern(pg, undefined,
            (fi) => {
                nFound++;
                assert(fi.fullPath.indexOf(nodeModulesDir) === 0,
                    `"${fi.fullPath}" doesn't start with "${nodeModulesDir}"`);
                assert(/\.d\.ts$/.test(fi.fullPath), `"${fi.fullPath}" doesn't end with ".d.ts"`);
            },
            (err) => {
                assert.fail(err.toString());
            });

        await assertTerminates(lsPatternPromise, 500);
        assert(nFound > 0);
    });
});

suite("lsRec", () => {
    test("terminates on invalid path", async () => {
        await assertTerminates(lsRec("/notexisting/path", (err) => { }));
    });
});