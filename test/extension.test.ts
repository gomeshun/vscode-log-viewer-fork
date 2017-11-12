import { toLogUri, fromLogUri } from "../src/logUri";
import * as vscode from "vscode";
import { lsPattern, lsRec } from "../src/fsUtil";
import { toPathGlob } from "../src/mmUtil";
import { delay } from "../src/util";
import * as assert from "assert";
import * as path from "path";

suite("toLogUri", () => {
    const titleTestCases = [
        "/foo/bar",
        "α😀😂😉ω",
        "C:\\ñ"
    ];
    const patternTestCases = [
        "/foo/bar/**/*.log",
        "C:\\user\\s & s*.log"
    ];
    test(`should not fail`, () => {
        for (const title of titleTestCases) {
            for (const pattern of patternTestCases) {
                const uri = toLogUri({ pattern: pattern, title: title });
                const w = fromLogUri(uri);

                //title may not be equal
                assert.equal(w.pattern, pattern);
            }
        }
    });

});

async function assertTerminates<T>(promise: Promise<T>, timeout?: number, message?: string): Promise<void> {
    let completed = false;
    promise.then(() => completed = true);
    await Promise.race([promise, delay(timeout || 10)]);
    assert(completed, message);
}

suite("lsPattern", () => {
    test("terminates on invalid path", async () => {
        const pg = toPathGlob("/notexisting/path");
        await assertTerminates(lsPattern(pg, undefined, (fi) => { }, (err) => { }));
    });

    test("node_modules/**/*.d.ts", async () => {
        const nodeModulesDir = path.resolve(__dirname, "..", "..", "node_modules");
        const pattern = path.join(nodeModulesDir, "**", "*.d.ts");
        const pg = toPathGlob(pattern);

        let nFound = 0;

        const lsPatternPromise = lsPattern(pg, undefined,
            (fi) => {
                nFound++;
                assert(fi.fullPath.indexOf(nodeModulesDir) === 0);
                assert(/\.d\.ts$/.test(fi.fullPath));
            },
            (err) => {
                assert.fail(err.toString());
            });

        await assertTerminates(lsPatternPromise, 100);
        assert(nFound > 0);
    });
});

suite("lsRec", () => {
    test("terminates on invalid path", async () => {
        await assertTerminates(lsRec("/notexisting/path", (err) => { }));
    });
});