// tslint:disable:no-console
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

    fileIt(files);
}

async function delay(ms: number): Promise<void> {
    return new Promise<void>((res) => {
        setTimeout(() => res(), ms);
    });
}

async function fileIt(files: string[]) {
    for (const file of files) {
        const destFile = path.join(dest, path.basename(file));
        const dstFd = await fs.open(destFile, "w");
        const srcFd = await fs.open(file, "r");
        const srcSize = (await fs.stat(file)).size;
        chunksIt(srcFd, srcSize, dstFd);
        await delay(5000 + 5000 * Math.random());
    }
}

const buff = new Buffer(128);

async function chunksIt(srcFd: number, srcSize: number, destFd: number) {
    try {
        let offset = 0;
        while (offset < srcSize) {
            const res = await fs.read(srcFd, buff, 0, buff.length, offset);
            const wres = await fs.write(destFd, buff, 0, "utf8");
            offset += buff.length;
            await delay(500 + 500 * Math.random());
        }
    } catch (error) {
        console.log(error);
    } finally {
        await fs.close(srcFd);
        await fs.close(destFd);
    }
}
