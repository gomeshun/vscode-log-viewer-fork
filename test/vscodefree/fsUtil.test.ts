import * as assert from "assert";
import * as path from "path";
import { delay } from "../../src/util";
import { lsPattern, lsRec } from "../../src/fsUtil";
import { toPathGlob, PathGlob } from "../../src/mmUtil";

async function assertTerminates<T>(promise: Promise<T>, timeout?: number, message?: string): Promise<void> {
    let completed = false;
    promise.then(() => completed = true);
    await Promise.race([promise, delay(timeout || 10)]);
    assert(completed, message || "didn't complete in time");
}

suite("toPathGlob", () => {
    const samplePattern = "foo/(bar|baz)/*.d/**/*asd*";

    const expectedPatternParts = {
        head: "(bar|baz)",
        tail: {
            head: "*.d",
            tail: undefined
        },
    };

    test("simple relative path", () => {
        const expected: PathGlob = {
            basePath: "/home/berni/foo",
            patterns: expectedPatternParts,
            hasGlobstar: true,
            fullPattern: "/home/berni/" + samplePattern
        };
        const actual = toPathGlob(samplePattern, "/home/berni");
        assert.deepStrictEqual(expected, actual);
    });

    test("single dot relative paths", () => {
        const expected: PathGlob = {
            basePath: "/home/berni/foo",
            patterns: expectedPatternParts,
            hasGlobstar: true,
            fullPattern: "/home/berni/" + samplePattern
        };
        const actual = toPathGlob("./" + samplePattern, "/home/berni/");
        assert.deepStrictEqual(expected, actual);
    });

    test("double dot relative paths", () => {
        const expected: PathGlob = {
            basePath: "/home/foo",
            patterns: expectedPatternParts,
            hasGlobstar: true,
            fullPattern: "/home/" + samplePattern
        };
        const actual = toPathGlob("../" + samplePattern, "/home/berni");
        assert.deepStrictEqual(expected, actual);
    });

    test("absolute paths", () => {
        const expected: PathGlob = {
            basePath: "/home/berni/foo",
            patterns: expectedPatternParts,
            hasGlobstar: true,
            fullPattern: "/home/berni/" + samplePattern
        };
        const actualNoCwd = toPathGlob("/home/berni/" + samplePattern, undefined);
        assert.deepStrictEqual(expected, actualNoCwd);
        const actualCwd = toPathGlob("/home/berni/" + samplePattern, "/other/dir");
        assert.deepStrictEqual(expected, actualCwd);
    });
});

suite("lsPattern", () => {
    test("terminates on invalid path", async () => {
        const pg = toPathGlob("/notexisting/path");
        await assertTerminates(lsPattern(pg, undefined, (fi) => { }, (err) => { }));
    });

    test("node_modules/**/*.d.ts", async () => {
        const nodeModulesDir = path.resolve(__dirname, "..", "..", "..", "node_modules");

        // find expected files with lsRec
        const expectedFiles: string[] = [];

        const lsRecPromise = lsRec(nodeModulesDir,
            (fi) => {
                if (/\.d\.ts$/.test(fi.fullPath)) {
                    expectedFiles.push(fi.fullPath);
                }
            },
            (err) => {
                assert.fail(err.toString());
            });

        // find files with lsPattern
        const pattern = path.join(nodeModulesDir, "**", "*.d.ts");
        const pg = toPathGlob(pattern);

        const foundFiles: string[] = [];

        const lsPatternPromise = lsPattern(pg, undefined,
            (fi) => {
                foundFiles.push(fi.fullPath);
            },
            (err) => {
                assert.fail(err.toString());
            });

        await assertTerminates(lsPatternPromise, 500);
        await assertTerminates(lsRecPromise, 500);

        assert(foundFiles.length);

        assert.deepStrictEqual(foundFiles.sort(), expectedFiles.sort());
    });
});

suite("lsRec", () => {
    test("terminates on invalid path", async () => {
        await assertTerminates(lsRec("/notexisting/path", (err) => { }));
    });
});