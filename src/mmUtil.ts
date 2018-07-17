import * as path from "path";
import * as mm from "micromatch";
import { getConfig } from "./config";
import { assertNever } from "./util";

interface BeforeGlostarPartsBuilder {
    readonly head: string;
    tail: BeforeGlostarPartsBuilder | undefined;
}

export interface BeforeGlobstarParts {
    readonly head: string;
    readonly tail: BeforeGlobstarParts | undefined;
}

export interface PathPattern {
    readonly basePath: string;
    readonly pattern: string;
    readonly beforGlobstarParts: BeforeGlobstarParts | undefined;
    readonly hasGlobstar: boolean;
}

function append(bgp: BeforeGlostarPartsBuilder | undefined, pattern: string): BeforeGlostarPartsBuilder {
    if (!bgp) {
        return {
            head: pattern,
            tail: undefined,
        };
    } else {
        bgp.tail = append(bgp.tail, pattern);
        return bgp;
    }
}

function getPathSplit(): string | RegExp {
    switch (path.sep) {
        case "/":
            return "/";
        case "\\":
            if (getConfig("useForwardSlashAsPathSeparatorOnWindows")) {
                return "/";
            } else {
                return /[\/\\]/;
            }
        default:
            return assertNever(path.sep);
    }
}

// mm needs "/" as path separator always
const patternPathSep = "/";

export function parsePattern(pattern: string): PathPattern {
    const pathSplit = getPathSplit();
    const parts = pattern.split(pathSplit);

    let kind: "inBasePath" | "afterGlobstar" | "inPattern" = "inBasePath";

    const baseParts: string[] = [];
    const restParts: string[] = [];
    let beforeGlobstarParts: BeforeGlostarPartsBuilder | undefined;

    const basePathOkNodes = ["bos", "eos", "text", "escape", "dot"];
    for (const part of parts) {
        if (kind !== "afterGlobstar") {
            const ast = mm.parse(part) as AstRoot;
            if (ast.nodes.some(n => n.type === "globstar")) {
                kind = "afterGlobstar";
            } else if (kind === "inBasePath" && !ast.nodes.every(n => basePathOkNodes.indexOf(n.type) > -1)) {
                kind = "inPattern";
            }
        }

        switch (kind) {
            case "inBasePath":
                baseParts.push(part);
                break;
            case "inPattern":
                restParts.push(part);
                beforeGlobstarParts = append(beforeGlobstarParts, part);
                break;
            case "afterGlobstar":
                restParts.push(part);
                break;
        }
    }

    // cannot use path.join here because we would lose leading "/" (or "\" in windows)
    // like this instead of join, to have trailing path.sep
    // to distinguish root [""] => "/"
    // from relative path [] => ""
    let basePath = "";
    for (const basePart of baseParts) {
        basePath += basePart + path.sep;
    }
    const pat = restParts.join(patternPathSep);
    return {
        basePath: basePath,
        beforGlobstarParts: beforeGlobstarParts,
        pattern: pat,
        hasGlobstar: kind === "afterGlobstar",
    };
}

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

export function toPathMatcher(pattern: string, options?: PathMatcherOptions): PathMatcher {
    const parsed = parsePattern(pattern);

    let basePath = parsed.basePath;
    let fullPattern = pattern;
    if (options && options.cwd && !path.isAbsolute(basePath)) {
        basePath = path.join(options.cwd, basePath);
        fullPattern = path.join(options.cwd, pattern);
    }
    //use "/" as dir separator for pattern
    //because "\" won't work properly with micromatch
    // TODO
    if (path.sep !== "/") {
        fullPattern = fullPattern.split(path.sep).join("/");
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
        patterns: parsed.beforGlobstarParts,
        hasGlobstar: parsed.hasGlobstar,
        fullPathMatcher: fullPathMatcher,
        nameIgnoreMatcher: nameIgnoreMatcher
    };
}

const myMmOptions: mm.Options = {
    dot: true
};

export function myIsMatch(str: string, pattern: string): boolean {
    if (path.sep === "\\") {
        //micromatch doesn't work properly with "\" as directory separator
        //replace with "/" for matching
        str = str.replace(/\\/g, "/");
    }
    return mm.isMatch(str, pattern, myMmOptions);
}

export function myMatcher(pattern: string): (str: string) => boolean {
    const matcher = mm.matcher(pattern, myMmOptions);
    if (path.sep === "\\") {
        //micromatch doesn't work properly with "\" as directory separator
        //replace with "/" for matching
        return (str) => matcher(str.replace(/\\/g, "/"));
    } else {
        return matcher;
    }
}