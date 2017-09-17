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
export function log(x: any) {
    if (!outputChannel) {
        outputChannel = vscode.window.createOutputChannel("Extension Output");
        outputChannel.show();
    }
    if (typeof x === "string") {
        outputChannel.appendLine(x);
    } else {
        const str = JSON.stringify(x, undefined, "\t");
        outputChannel.appendLine(str);
    }
}

export async function delay(ms: number): Promise<void> {
    return new Promise<void>((res) => {
        setTimeout(() => res(), ms);
    });
}

export class Deferred<T> {
    public readonly promise: Promise<T>;
    private _resolve: (x: T) => void;
    private _reject: (reason?: any) => void;

    public get resolve() {
        return this._resolve;
    }

    public get reject() {
        return this._reject;
    }

    constructor() {
        this.promise = new Promise((resolve, reject) => {
            this._reject = reject;
            this._resolve = resolve;
        });
    }
}
