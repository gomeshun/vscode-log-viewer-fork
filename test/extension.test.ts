import * as assert from "assert";
import * as logUri from "../src/logUri";

suite("logUri", () => {

    test(`should not fail`, () => {

        const titleTestCases = [
            "/foo/bar",
            "α😀😂😉ω",
            "C:\\ñ.loga"
        ];
        const patternTestCases = [
            "/foo/bar/**/*.log",
            "C:\\user\\s & s*.log"
        ];

        for (const title of titleTestCases) {
            for (const pattern of patternTestCases) {
                const expected: logUri.Watch = {
                    index: Math.round(Math.random() * 1000),
                    pattern: pattern,
                    title: title
                };
                const uri = logUri.toLogUri(expected);
                const actual = logUri.fromLogUri(uri);

                assert.deepStrictEqual(actual, expected);
            }
        }
    });

    test(`picks right extension`, () => {

        const testCases: Array<{ input: string, expected: string }> = [
            { input: "/foo/bar/**/*.log", expected: ".log" },
            { input: "/foo/bar{1,3}/**/*.log*", expected: ".log" },
            { input: "/foo/bar/**/*asd*txt", expected: ".log" },
            { input: "/foo/bar/**/*asd*txt.", expected: ".log" },
            { input: "/foo/(bar|baz)/**/*asd*.txt", expected: ".txt" },
            { input: "/foo/bar/**/*a[a]sd*.xml", expected: ".xml" },
        ];

        function verifyExtension(wc: logUri.Watch, expectedExtension: string) {
            const uri = logUri.toLogUri(wc);
            assert(uri.path.endsWith(expectedExtension),
                `Pattern: ${wc.pattern}, "${uri.toString()}" didn't end with "${expectedExtension}"`);
        }

        for (const tc of testCases) {
            verifyExtension({ index: 134, pattern: tc.input }, tc.expected);
            verifyExtension({ index: 556, pattern: tc.input, title: "some title" }, tc.expected);
        }
    });
});
