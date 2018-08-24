import { testStorage } from "./util";
import * as path from "path";

type PathSep = typeof path.sep;
const myPath = {
    get PathSep(): PathSep {
        const testPathSep = testStorage.get<PathSep>("TestSep");
        if (typeof testPathSep !== "undefined") {
            return testPathSep;
        }
        return path.sep;
    },
    testSetPathSep(pathSep: PathSep) {
        testStorage.set("TestSep", pathSep);
    },
};

export = myPath;