"use strict";
// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from "vscode";
import * as glob from "glob";

const MaxRange = new vscode.Range(
    new vscode.Position(0, 0),
    new vscode.Position(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)
);

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

    const logProvider = new LogProvider();
    context.subscriptions.push(logProvider);
    context.subscriptions.push(
        vscode.workspace.registerTextDocumentContentProvider("log", logProvider)
    );

    vscode.workspace.openTextDocument(
        vscode.Uri.parse("log:///home/berni/Documentos/src/test/logs/*.log"))
        .then(doc => {
            vscode.window.showTextDocument(doc);
        });
}

// this method is called when your extension is deactivated
export function deactivate() {
}

const globPromise = (pattern: string) => {
    return new Promise<string[]>((resolve, reject) => {
        glob(pattern, (err, matches) => {
            if (err) {
                reject(err);
            } else {
                resolve(matches);
            }
        });
    });
}


class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {

    private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly WatchedUris: Map<vscode.Uri, string> = new Map();
    private readonly Interval: NodeJS.Timer;

    constructor() {
        const self = this;
        this.Interval = setInterval(async () => {
            await self.checkUris();
        }, 1000);
    }

    private async checkUris() {
        const promises: Promise<string>[] = [];
        for (const uri of this.WatchedUris.keys()) {
            promises.push(this.checkUri(uri));
        }
        await Promise.all(promises);
    }

    private async checkUri(uri: vscode.Uri) {
        const files = await globPromise(uri.fsPath);
        const curText = files.join("\n");
        const prevText = this.WatchedUris.get(uri);
        if (prevText !== curText) {
            this.WatchedUris.set(uri, curText);
            this._onDidChange.fire(uri);
            return curText;
        }
        return prevText;
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken) {
        return await this.checkUri(uri);
    }

    unWatch(uri: vscode.Uri) {
        this.WatchedUris.delete(uri);
        //TODO fire onChange event?
    }

    dispose() {
        clearInterval(this.Interval);
        this.WatchedUris.clear();
        this._onDidChange.dispose();
    }
}