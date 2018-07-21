import * as assert from "assert";
import { testSetConfiguration } from "../../src/config";
import { testSetPathSep } from "../../src/pathUtil";
import { parsePattern } from "../../src/pathPattern";

suite("parsePattern", () => {
    test("windows and escape characters", () => {
        testSetConfiguration({ windows: { allowBackslashAsPathSeparator: false } });
        testSetPathSep("\\");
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
});

suite("parsePattern", () => {
    test("windows and backslash path sep", () => {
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