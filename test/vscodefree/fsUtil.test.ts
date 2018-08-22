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

suite("toPathGlob", () => {
    const samplePattern = "(bar|baz)/*.d/**/*asd*";

    const expectedPatternParts = {
        head: "(bar|baz)",
        tail: {
            head: "*.d",
            tail: undefined
        },
    };

    test("empty relative path", () => {
        const pathGlob = toPathMatcher(samplePattern, { cwd: "/home/berni/" });
        assert.equal(pathGlob.basePath, "/home/berni/");
        assert.deepStrictEqual(pathGlob.patterns, expectedPatternParts);
        assert(pathGlob.hasGlobstar);
    });

    test("simple relative path", () => {
        const pattern = "foo/" + samplePattern;
        const pathGlob = toPathMatcher(pattern, { cwd: "/home/berni" });
        assert.equal(pathGlob.basePath, "/home/berni/foo/");
        assert.deepStrictEqual(pathGlob.patterns, expectedPatternParts);
        assert(pathGlob.hasGlobstar);
    });

    test("single dot relative path", () => {
        const pattern = "./foo/" + samplePattern;
        const pathGlob = toPathMatcher(pattern, { cwd: "/home/berni/" });
        assert.equal(pathGlob.basePath, "/home/berni/foo/");
        assert.deepStrictEqual(pathGlob.patterns, expectedPatternParts);
        assert(pathGlob.hasGlobstar);
    });

    test("double dot relative path", () => {
        const pattern = "../foo/" + samplePattern;
        const pathGlob = toPathMatcher(pattern, { cwd: "/home/berni" });
        assert.equal(pathGlob.basePath, "/home/foo/");
        assert.deepStrictEqual(pathGlob.patterns, expectedPatternParts);
        assert(pathGlob.hasGlobstar);
    });

    test("absolute path", () => {
        const pattern = "/home/berni/foo/" + samplePattern;
        {
            const pathGlobNoCwd = toPathMatcher(pattern);
            assert.equal(pathGlobNoCwd.basePath, "/home/berni/foo/");
            assert.deepStrictEqual(pathGlobNoCwd.patterns, expectedPatternParts);
            assert(pathGlobNoCwd.hasGlobstar);
        }

        {
            const pathGlobCwd = toPathMatcher(pattern, { cwd: "/other/dir" });
            assert.equal(pathGlobCwd.basePath, "/home/berni/foo/");
            assert.deepStrictEqual(pathGlobCwd.patterns, expectedPatternParts);
            assert(pathGlobCwd.hasGlobstar);
        }
    });

    test("absolute path, base path is root", () => {
        const pattern = "/" + samplePattern;
        {
            const pathGlobNoCwd = toPathMatcher(pattern);
            assert.equal(pathGlobNoCwd.basePath, "/");
            assert.deepStrictEqual(pathGlobNoCwd.patterns, expectedPatternParts);
            assert(pathGlobNoCwd.hasGlobstar);
        }

        {
            const pathGlobCwd = toPathMatcher(pattern, { cwd: "/other/dir" });
            assert.equal(pathGlobCwd.basePath, "/");
            assert.deepStrictEqual(pathGlobCwd.patterns, expectedPatternParts);
            assert(pathGlobCwd.hasGlobstar);
        }
    });

    test("path to file", () => {
        const pattern = ".gitignore";
        const pathGlob = toPathMatcher(pattern, { cwd: "/home/berni/foo/" });
        const expectedPath = "/home/berni/foo/.gitignore";
        assert.equal(pathGlob.basePath, expectedPath);
        assert(pathGlob.fullPathMatcher(expectedPath), `"${expectedPath}" should match`);
        assert.equal(pathGlob.patterns, undefined);
        assert(!pathGlob.hasGlobstar);
    });
});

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