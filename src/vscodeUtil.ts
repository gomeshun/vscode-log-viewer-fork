import * as vscode from "vscode";

export const MaxRange = new vscode.Range(
    new vscode.Position(0, 0),
    new vscode.Position(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
);

let outputChannel: vscode.OutputChannel;
export function log(x: any) {
    if (!outputChannel) {
        outputChannel = vscode.window.createOutputChannel("log-viewer");
        outputChannel.show();
    }
    if (typeof x === "string") {
        outputChannel.appendLine(x);
    } else {
        const str = JSON.stringify(x, undefined, "\t");
        outputChannel.appendLine(str);
    }
}

let _devEnv = false;
export function setDevEnv(val: boolean) {
    _devEnv = val;
}

export function isDevEnv() {
    return _devEnv;
}
