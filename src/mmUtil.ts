import * as path from "path";
import * as mm from "micromatch";

interface PatternPartBuilder {
    readonly head: string;
    tail: PatternPartBuilder | undefined;
}

export interface PatternParts {
    readonly head: string;
    readonly tail: PatternParts | undefined;
}

export interface PathGlob {
    readonly basePath: string;
    readonly patterns: PatternParts | undefined;
    readonly hasGlobstar: boolean;
    readonly fullPattern: string;
}

function append(pps: PatternPartBuilder | undefined, pattern: string): PatternPartBuilder {
    if (!pps) {
        return {
            head: pattern,
            tail: undefined,
        };
    } else {
        pps.tail = append(pps.tail, pattern);
        return pps;
    }
}

export function toPathGlob(pattern: string): PathGlob {
    const pathSep = path.sep;
    const parts = pattern.split(pathSep);
    let inBasePath = true;
    const baseParts: string[] = [];
    let patternParts: PatternPartBuilder | undefined;
    const basePathOkNodes = ["bos", "eos", "text", "escape"];
    let hasGlobstar = false;
    for (const part of parts) {
        const ast = mm.parse(part) as AstRoot;
        if (ast.nodes.some(n => n.type === "globstar")) {
            hasGlobstar = true;
            break;
        } else if (inBasePath) {
            if (ast.nodes.every(n => basePathOkNodes.indexOf(n.type) > -1)) {
                baseParts.push(part);
            } else {
                inBasePath = false;
                patternParts = append(patternParts, part);
            }
        } else {
            patternParts = append(patternParts, part);
        }
    }
    return {
        basePath: baseParts.join(pathSep),
        patterns: patternParts,
        hasGlobstar: hasGlobstar,
        //use "/" as dir separator for pattern
        //because "\" won't work properly with micromatch
        fullPattern: parts.join("/"),
    };
}

export function myIsMatch(str: string, pattern: string): boolean {
    if (path.sep === "\\") {
        //micromatch doesn't work properly with "\" as directory separator
        //replace with "/" for matching
        str = str.replace(/\\/g, "/");
    }
    return mm.isMatch(str, pattern);
}