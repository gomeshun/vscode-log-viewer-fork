import * as fs from "fs-extra";
import * as path from "path";
import { globPromise } from "./globWatcher";

import { StringDecoder } from "string_decoder";

const decoder = new StringDecoder("utf8");

const src = "/home/berni/Documentos/src/log-viewer/sample-logs/**/*.log";
const dest = "/home/berni/Documentos/src/test/sample-logs/the-logs/";

export async function start() {
    await fs.remove(dest);
    await fs.mkdirp(dest);

    const files = await globPromise(src);

    fileIt(files, 0);
}

async function fileIt(files: string[], i: number) {
    const file = files[i];
    if (file) {
        const destFile = path.join(dest, path.basename(file));
        const buff = await fs.readFile(file);
        const text = decoder.write(buff);
        if (/error/.test(text)) {
            const lines = text.split(/\r?\n/);
            linesIt(lines, destFile, 0);
        }
        const offset = 5000 * Math.random();
        setTimeout(() => {
            fileIt(files, i + 1);
        }, 5000 + offset);
    }
}

async function linesIt(lines: string[], destFile: string, i: number) {
    const line = lines[i];
    if (line) {
        await fs.appendFile(destFile, line + "\n");
        const offset = 500 * Math.random();
        setTimeout(() => {
            linesIt(lines, destFile, i + 1);
        }, 500 + offset);
    }
}
