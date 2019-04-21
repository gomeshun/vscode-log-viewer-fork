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