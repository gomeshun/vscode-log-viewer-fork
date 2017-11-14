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
                const uri = logUri.toLogUri({ pattern: pattern, title: title });
                const w = logUri.fromLogUri(uri);

                assert.equal(w.title, title);
                assert.equal(w.pattern, pattern);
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

        function verifyExtension(wc: { pattern: string; title?: string; }, expectedExtension: string) {
            const uri = logUri.toLogUri(wc);
            assert(uri.path.endsWith(expectedExtension),
                `Pattern: ${wc.pattern}, "${uri.toString()}" didn't end with "${expectedExtension}"`);
        }

        for (const tc of testCases) {
            verifyExtension({ pattern: tc.input }, tc.expected);
            verifyExtension({ pattern: tc.input, title: "some title" }, tc.expected);
        }
    });
});
