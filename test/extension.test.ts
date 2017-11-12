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
});
