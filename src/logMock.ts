import * as fs from "fs-extra";
import * as path from "path";
import { globPromise } from "./globWatcher";


const src = "/home/berni/Documentos/src/log-viewer/sample-logs/**/*.log";
const dest = "/home/berni/Documentos/src/test/sample-logs/";

export default async function start() {
    await fs.remove(dest);

    const files = await globPromise(src);
    let i = 0;
    const handle = setInterval(async () => {
        const file = files[i];
        if (file) {
            const destFile = path.join(dest, path.basename(file));
            await fs.copy(file, destFile);
            i++;
        } else {
            clearInterval(handle);
        }
    }, 500);
}