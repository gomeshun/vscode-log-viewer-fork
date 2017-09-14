import * as fs from "fs-extra";
import * as mm from "minimatch";

//TODO Incomplete
export default async function myGlob(segments: string[]): Promise<string[]> {
    const delim = "/";

    if (segments.length === 0) {
        return [];
    }

    const acc = [];
    for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        if (seg.indexOf("*") >= 0) {
            const dir = acc.join(delim);
            const files = await fs.readdir(dir);
            const matches = mm.match(files, seg);
            const resAcc = [];
            for (const m of matches) {
                const newSegs = segments.map((s, j) => j === i ? m : s);
                const res = await myGlob(newSegs);
                resAcc.push(...res);
            }
            return resAcc;
        } else {
            acc.push(seg);
        }
    }

    const path = acc.join(delim);
    try {
        const stat = await fs.stat(path);
        if (!stat.isDirectory()) {
            return [path];
        } else {
            const files = await fs.readdir(path);
            return files;
        }
    } catch (err) {
        //console.log(err);
        return [];
    }
}