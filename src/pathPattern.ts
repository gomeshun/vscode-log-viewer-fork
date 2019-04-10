import * as mm from "micromatch";
import * as path from "path";
import { getInstace } from "./container";

export type FixedPattern = string & { _fixed_pattern_tag_: unknown };

interface BeforeGlostarPartsBuilder {
    readonly head: FixedPattern;
    tail: BeforeGlostarPartsBuilder | undefined;
}

export interface BeforeGlobstarParts {
    readonly head: FixedPattern;
    readonly tail: BeforeGlobstarParts | undefined;
}

export interface PathPattern {
    readonly basePath: string;
    readonly pattern: FixedPattern | null;
    readonly beforGlobstarParts: BeforeGlobstarParts | undefined;
    readonly hasGlobstar: boolean;
}

export interface FullPathPattern {
    readonly basePath: string;
    readonly fullPattern: FixedPattern;
    readonly beforGlobstarParts: BeforeGlobstarParts | undefined;
    readonly hasGlobstar: boolean;
}

function append(bgp: BeforeGlostarPartsBuilder | undefined, pattern: FixedPattern): BeforeGlostarPartsBuilder {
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

function backslashPathSepAllowed(): boolean {
    if (path.sep === "/") {
        return false;
    }
    return getInstace("config").get("windows").allowBackslashAsPathSeparator;
}

function patternSplit(pattern: string): FixedPattern[] {
    let sep: string | RegExp = "/";
    if (backslashPathSepAllowed()) {
        sep = /[\/\\]/;
    }
    return pattern.split(sep) as FixedPattern[];
}

function patternJoin(parts: FixedPattern[]): FixedPattern {
    return parts.join("/") as FixedPattern;
}

function patternResolve(basePath: string, pattern: FixedPattern | null): FixedPattern {
    basePath = fixPathSeparators(basePath)
        .replace(/\/$/, "");
    let res: string;
    if (pattern) {
        res = basePath + "/" + pattern;
    } else {
        res = basePath;
    }
    return res as FixedPattern;
}

/**
 * use "/" as dir separator for pattern
 * because "\" won't work properly with micromatch
 */
export function fixPatternPathSeparators(pattern: string): FixedPattern {
    if (backslashPathSepAllowed()) {
        // if here "\" means dir separator not escaped char
        return pattern.replace(/\\/g, "/") as FixedPattern;
    }
    // here "\" means escaped char
    return pattern as FixedPattern;
}

function getUnescapedPathSegment(ast: AstRoot): string | null {
    let sb = "";
    for (const node of ast.nodes) {
        switch (node.type) {
            // basePathOkNodes
            case "bos":
            case "eos":
            case "text":
            case "escape":
            case "dot":
                sb += node.val;
                break;
            default:
                return null;
        }
    }
    return sb;
}

export function parsePattern(pattern: string): PathPattern {
    const parts = patternSplit(pattern);

    let kind: "inBasePath" | "afterGlobstar" | "inPattern" = "inBasePath";

    const basePathParts: string[] = [];
    const patternParts: FixedPattern[] = [];
    let beforeGlobstarParts: BeforeGlostarPartsBuilder | undefined;

    for (const part of parts) {
        if (kind !== "afterGlobstar") {
            const ast = mm.parse(part) as AstRoot;
            if (ast.nodes.some(n => n.type === "globstar")) {
                kind = "afterGlobstar";
            } else if (kind === "inBasePath") {
                const pathPart = getUnescapedPathSegment(ast);
                if (pathPart !== null) {
                    basePathParts.push(pathPart);
                } else {
                    kind = "inPattern";
                }
            }
        }

        switch (kind) {
            case "inPattern":
                patternParts.push(part);
                beforeGlobstarParts = append(beforeGlobstarParts, part);
                break;
            case "afterGlobstar":
                patternParts.push(part);
                break;
        }
    }

    if (patternParts.length) {
        // to distinguish root [""] => ["", ""] => "/"
        // from relative path [] => [""] => ""
        basePathParts.push("");
    }

    const basePath = basePathParts.join(path.sep);
    const patternPart = patternParts.length
        ? patternJoin(patternParts)
        : null;
    return {
        basePath: basePath,
        beforGlobstarParts: beforeGlobstarParts,
        pattern: patternPart,
        hasGlobstar: kind === "afterGlobstar",
    };
}

/**
 * micromatch doesn't work properly with "\" as directory separator
 * replace with "/" for matching
 */
export function fixPathSeparators(somePath: string): string {
    if (path.sep === "\\") {
        return somePath.replace(/\\/g, "/");
    }
    return somePath;
}

export function toFullPathPattern(pattern: string, cwd: string | undefined): FullPathPattern {
    const home = process.env.HOME;
    if (home) {
        pattern = pattern.replace(/^(~|\$HOME)(?=\W|$)/, home);
    }
    const parsed = parsePattern(pattern);

    let basePath = parsed.basePath;
    let fullPattern = fixPatternPathSeparators(pattern);
    if (cwd && !path.isAbsolute(basePath)) {
        basePath = path.join(cwd, basePath);
        fullPattern = patternResolve(basePath, parsed.pattern);
    }

    return {
        basePath: basePath,
        beforGlobstarParts: parsed.beforGlobstarParts,
        fullPattern: fullPattern,
        hasGlobstar: parsed.hasGlobstar,
    };
}