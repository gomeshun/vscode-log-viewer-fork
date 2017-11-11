import { toLogUri, fromLogUri } from "../src/logUri";
import * as vscode from "vscode";
import { lsPattern, lsRec } from "../src/fsUtil";
import { toPathGlob } from "../src/mmUtil";
import { delay } from "../src/util";
import * as assert from "assert";

suite("toLogUri", () => {
    const titleTestCases = [
        "/foo/bar",
        "α😀😂😉ω"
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

suite("lsPattern", () => {
    test("terminates on invalid path", async () => {
        const pg = toPathGlob("/notexisting/path");
        let completed = false;
        const lsPatternPromise = lsPattern(pg, undefined, (fi) => { }, (err) => { })
            .then(() => {
                completed = true;
            });
        await delay(10);
        assert(completed, "lsPattern didn't return");
    });
});

suite("lsRec", () => {
    test("terminates on invalid path", async () => {
        const pg = toPathGlob("/notexisting/path");
        let completed = false;
        const lsRecPromise = lsRec("/notexisting/path", (err) => { })
            .then(() => {
                completed = true;
            });
        await delay(10);
        assert(completed, "lsRec didn't return");
    });
});