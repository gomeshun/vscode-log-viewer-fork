import * as fs from "fs-extra";
import * as pth from "path";
import { delay } from "./util";
import { log } from "./vscodeUtil";
import { lsRec, FileInfo } from "./fsUtil";

import { StringDecoder } from "string_decoder";

const decoder = new StringDecoder("utf8");

const src = "/home/berni/Documentos/src/log-viewer/sample-logs/";
const dest = "/home/berni/Documentos/src/test/sample-logs/the-logs/";

export async function start() {
    await fs.remove(dest);
    await fs.mkdirp(dest);

    const files: FileInfo[] = [];
    await lsRec(src, f => {
        if (!/\/iis\//.test(f.fullPath)) {
            files.push(f);
        }
    });

    fileIt(files);
}

async function fileIt(fis: FileInfo[]) {
    for (const fi of fis) {
        const destFile = pth.join(dest, pth.basename(fi.fullPath));
        const dstFd = await fs.open(destFile, "w");
        const srcFd = await fs.open(fi.fullPath, "r");
        const srcSize = fi.stats.size;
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
        log(error);
    } finally {
        await fs.close(srcFd);
        await fs.close(destFd);
    }
}
