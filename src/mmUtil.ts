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
    readonly nameIgnoreMatcher: (name: string) => boolean;
    readonly fullPathMatcher: (path: string) => boolean;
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

export interface PathGlobOptions {
    cwd?: string;
    nameIgnorePattern?: string;
}

export function toPathGlob(pattern: string, options?: PathGlobOptions): PathGlob {
    let pathSplit: string | RegExp = path.sep;
    if (pathSplit === "\\") {
        // both in windows
        pathSplit = /[\/\\]/;
    }
    const parts = pattern.split(pathSplit);
    let inBasePath = true;
    const baseParts: string[] = [];
    let patternParts: PatternPartBuilder | undefined;
    const basePathOkNodes = ["bos", "eos", "text", "escape", "dot"];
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

    let fullPattern = pattern;
    // cannot use path.join here because we would lose leading "/" (or "\" in windows)
    let basePath = baseParts.join(path.sep);
    if (options && options.cwd && !path.isAbsolute(basePath)) {
        basePath = path.join(options.cwd, basePath);
        fullPattern = path.join(options.cwd, pattern);
    }
    //use "/" as dir separator for pattern
    //because "\" won't work properly with micromatch
    if (pathSplit !== "/") {
        fullPattern = fullPattern.split(pathSplit).join("/");
    }

    const fullPathMatcher = myMatcher(fullPattern);
    let nameIgnoreMatcher: (name: string) => boolean;
    if (options && options.nameIgnorePattern) {
        nameIgnoreMatcher = myMatcher(options.nameIgnorePattern);
    } else {
        nameIgnoreMatcher = (_) => false;
    }

    return {
        basePath: basePath,
        patterns: patternParts,
        hasGlobstar: hasGlobstar,
        fullPathMatcher: fullPathMatcher,
        nameIgnoreMatcher: nameIgnoreMatcher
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

export function myMatcher(pattern: string): (str: string) => boolean {
    const matcher = mm.matcher(pattern);
    if (path.sep === "\\") {
        //micromatch doesn't work properly with "\" as directory separator
        //replace with "/" for matching
        return (str) => matcher(str.replace(/\\/g, "/"));
    } else {
        return matcher;
    }
}