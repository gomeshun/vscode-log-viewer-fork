import * as path from "path";
import * as mm from "micromatch";
import { getConfig } from "./config";

export type FixedPattern = string & { _fixed_pattern_tag_: any };

function asFixedPattern(pattern: string): FixedPattern {
    return pattern as any;
}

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
    readonly pattern: FixedPattern;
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

function splitPattern(pattern: string): FixedPattern[] {
    let sep: string | RegExp = "/";
    if (path.sep === "\\" && !getConfig("useForwardSlashAsPathSeparatorOnWindows")) {
        sep = /[\/\\]/;
    }
    return pattern.split(sep) as any;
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
    const parts = splitPattern(pattern);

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

    // cannot use path.join here because we would lose leading "/" (or "\" in windows)
    // like this instead of join, to have trailing path.sep
    // to distinguish root [""] => "/"
    // from relative path [] => ""
    let basePath = "";
    for (const basePart of basePathParts) {
        basePath += basePart + path.sep;
    }
    const patternPart = asFixedPattern(patternParts.join("/"));
    return {
        basePath: basePath,
        beforGlobstarParts: beforeGlobstarParts,
        pattern: patternPart,
        hasGlobstar: kind === "afterGlobstar",
    };
}

export function patternResolve(basePath: string, pattern: FixedPattern): FixedPattern {
    basePath = basePath
        .replace(path.sep, "/")
        .replace(/\/$/, "");
    return asFixedPattern(basePath + "/" + pattern);
}

/**
 * use "/" as dir separator for pattern
 * because "\" won't work properly with micromatch
 */
export function fixPatternPathSeparators(pattern: string): FixedPattern {
    if (path.sep === "\\") {
        if (!getConfig("useForwardSlashAsPathSeparatorOnWindows")) {
            return asFixedPattern(pattern.replace(/\\/g, "/"));
        }
    }
    return asFixedPattern(pattern);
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