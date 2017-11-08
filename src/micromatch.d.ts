declare module "micromatch" {
    namespace micromatch {
        interface Options {
            basename?: boolean;
            bash?: boolean;
            cache?: boolean;
            dot?: boolean;
            failglob?: boolean;
            ignore?: boolean;
            matchBase?: boolean;
            nobrace?: boolean;
            nocase?: boolean;
            nodupes?: boolean;
            noext?: boolean;
            noglobstar?: boolean;
            nonull?: boolean;
            nullglob?: boolean;
            snapdragon?: boolean;
            sourcemap?: boolean;
            unescape?: boolean;
            unixify?: boolean;

        }

        interface AstRoot {
            type: "root";
            errors: any[];
            input: string;
            nodes: AstNode[];
        }
        type AstNode = AstBraceNode | AstValNode | AstDotNode;
        interface AstBraceNode {
            type: "brace";
            nodes: AstNode[]
        }
        type AstValNodeTypes =
            | "text"
            | "escape"
            | "bos"
            | "eos"
            | "star"
            | "globstar"
            | "slash";
        interface AstValNode {
            type: AstValNodeTypes;
            val: string;
        }
        interface AstDotNode {
            type: "dot";
            dotfiles: boolean;
            val: string;
        }
    }

    interface Micromatch {
        (list: string[], patterns: string | string[], options?: micromatch.Options): string[];
        match(list: string[], pattern: string, options?: micromatch.Options): string[];
        isMatch(string: string, pattern: string, options?: micromatch.Options): boolean;
        matcher(pattern: string, options?: micromatch.Options): (string: string) => boolean;
        parse(str: string, options?: micromatch.Options): micromatch.AstRoot;
    }

    const micromatch: Micromatch;
    export = micromatch;
}