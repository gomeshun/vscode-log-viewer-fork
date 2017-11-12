import * as assert from "assert";
import * as logUri from "../src/logUri";

suite("logUri", () => {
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
                const uri = logUri.toLogUri({ pattern: pattern, title: title });
                const w = logUri.fromLogUri(uri);

                //title may not be equal
                assert.equal(w.pattern, pattern);
            }
        }
    });
});
