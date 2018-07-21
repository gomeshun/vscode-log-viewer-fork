import { ensureTest } from "./util";
import * as path from "path";

let _pathSep = path.sep;

const myPath = {
    get PathSep(): typeof path.sep {
        return _pathSep;
    },
    testSetPathSep(pathSep: typeof path.sep) {
        ensureTest();
        _pathSep = pathSep;
    }
};

export = myPath;