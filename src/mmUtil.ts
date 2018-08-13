import * as path from "path";
import * as mm from "micromatch";
import {
    BeforeGlobstarParts, FixedPattern,
    fixPathSeparators, parsePattern, fixPatternPathSeparators, patternResolve
} from "./pathPattern";

export interface PathMatcher {
    readonly basePath: string;
    readonly patterns: BeforeGlobstarParts | undefined;
    readonly hasGlobstar: boolean;
    readonly nameIgnoreMatcher: (name: string) => boolean;
    readonly fullPathMatcher: (path: string) => boolean;
}

export interface PathMatcherOptions {
    cwd?: string;
    nameIgnorePattern?: string;
}

const myMmOptions: mm.Options = {
    dot: true,
    unixify: false,
};

export function myIsMatch(somePath: string, pattern: FixedPattern): boolean {
    somePath = fixPathSeparators(somePath);
    return mm.isMatch(somePath, pattern, myMmOptions);
}

export function myMatcher(pattern: FixedPattern): (str: string) => boolean {
    const matcher = mm.matcher(pattern, myMmOptions);
    if (path.sep === "\\") {
        //micromatch doesn't work properly with "\" as directory separator
        //replace with "/" for matching
        return (str) => matcher(str.replace(/\\/g, "/"));
    } else {
        return matcher;
    }
}

export function toPathMatcher(pattern: string, options?: PathMatcherOptions): PathMatcher {
    const parsed = parsePattern(pattern);

    let basePath = parsed.basePath;
    let fullPattern = fixPatternPathSeparators(pattern);
    if (options && options.cwd && !path.isAbsolute(basePath)) {
        basePath = path.join(options.cwd, basePath);
        fullPattern = patternResolve(basePath, parsed.pattern);
    }

    const fullPathMatcher = myMatcher(fullPattern);
    let nameIgnoreMatcher: (name: string) => boolean;
    if (options && options.nameIgnorePattern) {
        const nameIgnorePattern = fixPatternPathSeparators(options.nameIgnorePattern);
        nameIgnoreMatcher = myMatcher(nameIgnorePattern);
    } else {
        nameIgnoreMatcher = (_) => false;
    }

    return {
        basePath: basePath,
        patterns: parsed.beforGlobstarParts,
        hasGlobstar: parsed.hasGlobstar,
        fullPathMatcher: fullPathMatcher,
        nameIgnoreMatcher: nameIgnoreMatcher
    };
}