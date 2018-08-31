import * as vscode from "vscode";
import { performance } from "perf_hooks";

export const MaxRange = new vscode.Range(
    new vscode.Position(0, 0),
    new vscode.Position(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
);

function toStr(x: any): string {
    if (typeof x === "string") {
        return x;
    } else if (typeof x.toString === "function") {
        return x.toString();
    } else {
        return JSON.stringify(x, undefined, "\t");
    }
}

class Logger implements vscode.Disposable {

    private _outputChannel!: vscode.OutputChannel;
    private readonly _times: { [label: string]: number } = {};

    constructor() {
    }

    protected log(level: string, x: any): void {
        if (!this._outputChannel) {
            this._outputChannel = vscode.window.createOutputChannel("log-viewer");
            this._outputChannel.show();
        }
        const str = level + " " + toStr(x);
        this._outputChannel.appendLine(str);
    }

    public error(x: any): void {
        this.log("[ERROR]", x);
    }

    public debug(x: any): void {
        if (isDevEnv()) {
            this.log("[DEBUG]", x);
        }
    }

    public timeStart(label: string) {
        this._times[label] = performance.now();
    }
    public timeEnd(label: string) {
        const t0 = this._times[label];
        if (t0) {
            const t1 = performance.now();
            delete this._times[label];
            const ms = (t1 - t0).toFixed(2);
            this.debug(`${label} ${ms} ms`);
        }
    }

    public dispose() {
        if (this._outputChannel) {
            this._outputChannel.dispose();
        }
    }
}

export const logger = new Logger();

let _devEnv = false;
export function setDevEnv(val: boolean) {
    _devEnv = val;
}

export function isDevEnv() {
    return _devEnv;
}
