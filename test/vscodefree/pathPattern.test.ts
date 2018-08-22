import * as assert from "assert";
import { testSetConfiguration } from "../../src/config";
import { testSetPathSep } from "../../src/pathUtil";
import { parsePattern } from "../../src/pathPattern";
import { testStorage } from "../../src/util";

suite("parsePattern windows", () => {

    suiteSetup(() => {
        testSetConfiguration({ windows: { allowBackslashAsPathSeparator: false } });
        testSetPathSep("\\");
    });

    suiteTeardown(() => {
        testStorage.clear();
    });

    test("escape characters", () => {

        const parsed = parsePattern("C:/Program Files \\(x86\\)/MyApp/(server|client)/*.log");
        const expected = {
            basePath: "C:\\Program Files (x86)\\MyApp\\",
            beforGlobstarParts: {
                head: "(server|client)",
                tail: {
                    head: "*.log",
                    tail: undefined
                }
            },
            pattern: "(server|client)/*.log",
            hasGlobstar: false
        };
        assert.deepStrictEqual(parsed, expected);
    });

    test("backslash path sep", () => {
        testSetConfiguration({ windows: { allowBackslashAsPathSeparator: true } });
        testSetPathSep("\\");

        const parsed = parsePattern("\\\\server\\logs\\**\\*.log");
        const expected = {
            basePath: "\\\\server\\logs\\",
            beforGlobstarParts: undefined,
            pattern: "**/*.log",
            hasGlobstar: true
        };
        assert.deepStrictEqual(parsed, expected);
    });
});

suite("parsePattern", () => {

    test("concrete full path", () => {
        const parsed = parsePattern("/home/berni/app/debug.log");
        const expected = {
            basePath: "/home/berni/app/debug.log",
            beforGlobstarParts: undefined,
            pattern: null,
            hasGlobstar: false
        };
        assert.deepStrictEqual(parsed, expected);
    });

    test("concrete full path 1 level", () => {
        const parsed = parsePattern("/debug.log");
        const expected = {
            basePath: "/debug.log",
            beforGlobstarParts: undefined,
            pattern: null,
            hasGlobstar: false
        };
        assert.deepStrictEqual(parsed, expected);
    });

    test("concrete relative path", () => {
        const parsed = parsePattern("app/debug.log");
        const expected = {
            basePath: "app/debug.log",
            beforGlobstarParts: undefined,
            pattern: null,
            hasGlobstar: false
        };
        assert.deepStrictEqual(parsed, expected);
    });

    test("concrete relative path 1 level", () => {
        const parsed = parsePattern("debug.log");
        const expected = {
            basePath: "debug.log",
            beforGlobstarParts: undefined,
            pattern: null,
            hasGlobstar: false
        };
        assert.deepStrictEqual(parsed, expected);
    });
});