// tslint:disable:no-console
import * as fs from "fs-extra";
import * as pth from "path";
import { delay } from "./util";

import { StringDecoder } from "string_decoder";

const decoder = new StringDecoder("utf8");

const src = "/home/berni/Documentos/src/log-viewer/sample-logs/";
const dest = "/home/berni/Documentos/src/test/sample-logs/the-logs/";

export async function start() {
    await fs.remove(dest);
    await fs.mkdirp(dest);

    const files = await listRecursive(src);

    fileIt(files);
}

async function listRecursive(path: string): Promise<string[]> {

    async function step(p: string, acc: string[]): Promise<void> {
        const stat = await fs.stat(p);
        if (stat.isDirectory()) {
            const entries = await fs.readdir(p);
            for (const entry of entries) {
                await step(pth.join(p, entry), acc);
            }
        } else {
            acc.push(p);
        }
    }

    const files = new Array<string>();
    await step(path, files);
    return files;
}

async function fileIt(files: string[]) {
    for (const file of files) {
        const destFile = pth.join(dest, pth.basename(file));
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
