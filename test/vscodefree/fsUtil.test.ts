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
        const pathGlob = toPathGlob(samplePattern, { cwd: "/home/berni" });
        assert.equal(pathGlob.basePath, "/home/berni/foo");
        assert.deepStrictEqual(pathGlob.patterns, expectedPatternParts);
        assert(pathGlob.hasGlobstar);
    });

    test("single dot relative paths", () => {
        const pattern = "./" + samplePattern;
        const pathGlob = toPathGlob(pattern, { cwd: "/home/berni" });
        assert.equal(pathGlob.basePath, "/home/berni/foo");
        assert.deepStrictEqual(pathGlob.patterns, expectedPatternParts);
        assert(pathGlob.hasGlobstar);
    });

    test("double dot relative paths", () => {
        const pattern = "../" + samplePattern;
        const pathGlob = toPathGlob(pattern, { cwd: "/home/berni" });
        assert.equal(pathGlob.basePath, "/home/foo");
        assert.deepStrictEqual(pathGlob.patterns, expectedPatternParts);
        assert(pathGlob.hasGlobstar);
    });

    test("absolute paths", () => {
        const pattern = "/home/berni/" + samplePattern;
        {
            const pathGlobNoCwd = toPathGlob(pattern);
            assert.equal(pathGlobNoCwd.basePath, "/home/berni/foo");
            assert.deepStrictEqual(pathGlobNoCwd.patterns, expectedPatternParts);
            assert(pathGlobNoCwd.hasGlobstar);
        }

        {
            const pathGlobCwd = toPathGlob(pattern, { cwd: "/other/dir" });
            assert.equal(pathGlobCwd.basePath, "/home/berni/foo");
            assert.deepStrictEqual(pathGlobCwd.patterns, expectedPatternParts);
            assert(pathGlobCwd.hasGlobstar);
        }
    });
});

suite("lsPattern", () => {
    test("terminates on invalid path", async () => {
        const pg = toPathGlob("/notexisting/path");
        await assertTerminates(lsPattern(pg, (fi) => { }, (err) => { }));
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

        const lsPatternPromise = lsPattern(pg,
            (fi) => {
                foundFiles.push(fi.fullPath);
            },
            (err) => {
                assert.fail(err.toString());
            });

        await assertTerminates(lsPatternPromise, 500, "lsPatternPromise < 500ms");
        await assertTerminates(lsRecPromise, 500, "lsRecPromise < 500ms");

        assert(foundFiles.length);

        assert.deepStrictEqual(foundFiles.sort(), expectedFiles.sort());
    });
});

suite("lsRec", () => {
    test("terminates on invalid path", async () => {
        await assertTerminates(lsRec("/notexisting/path", (err) => { }));
    });
});