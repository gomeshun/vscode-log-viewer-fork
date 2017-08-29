import * as fs from "fs-extra";
import * as path from "path";
import { globPromise } from "./globWatcher";

import { StringDecoder } from "string_decoder";

const decoder = new StringDecoder("utf8");


const src = "/home/berni/Documentos/src/log-viewer/sample-logs/**/*.log";
const dest = "/home/berni/Documentos/src/test/sample-logs/";

export default async function start() {
    await fs.remove(dest);
    await fs.mkdirp(dest);

    const files = await globPromise(src);

    fileIt(files, 0);
}

function fileIt(files: string[], i: number) {
    (async () => {
        const file = files[i];
        if (file) {
            const destFile = path.join(dest, path.basename(file));
            const buff = await fs.readFile(file)
            const text = decoder.write(buff);
            if (!/error/.test(text)) {
                return;
            }
            const lines = text.split(/\r?\n/);
            linesIt(lines, destFile, 0);
            setTimeout(() => {
                fileIt(files, i + 1);
            }, 5000);
        }
    })();
}

function linesIt(lines: string[], destFile: string, i: number) {
    (async () => {
        const line = lines[i];
        if (line) {
            await fs.appendFile(destFile, line + "\n");
            setTimeout(() => {
                linesIt(lines, destFile, i + 1);
            }, 500);
        }
    })();
}