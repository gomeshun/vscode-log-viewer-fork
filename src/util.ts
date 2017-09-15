import * as vscode from "vscode";

export const MaxRange = new vscode.Range(
    new vscode.Position(0, 0),
    new vscode.Position(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
);

export function assertNever(x: never) {
    throw new Error(`${x} is not never`);
}

type Keys<T> = {
    [P in keyof T]: P
};

export function keys<T>(x: T): Keys<T> {
    const res: { [x: string]: string } = {};
    for (const k of Object.keys(x)) {
        res[k] = k;
    }
    return res as any as Keys<T>;
}

let outputChannel: vscode.OutputChannel;
export function log(x: string) {
    if (!outputChannel) {
        outputChannel = vscode.window.createOutputChannel("Extension Output");
        outputChannel.show();
    }
    outputChannel.appendLine(x);
}

export async function delay(ms: number): Promise<void> {
    return new Promise<void>((res) => {
        setTimeout(() => res(), ms);
    });
}
