import Mocha = require("mocha");
import { fdir } from "fdir";

export async function run(): Promise<void> {
    // Create the mocha test
    const mocha = new Mocha({
        ui: "tdd",
        color: true,
        grep: process.env["TEST_FILTER"],
    });

    const files = await new fdir()
        .glob("**/*.test.js")
        .withBasePath()
        .withSymlinks({ resolvePaths: false })
        .crawl(__dirname)
        .withPromise();
    for (const file of files) {
        mocha.addFile(file);
    }

    return new Promise((res, rej) => {
        mocha.run(failures => {
            if (failures > 0) {
                rej(new Error(`${failures} tests failed.`));
            } else {
                res();
            }
        });
    });
}
