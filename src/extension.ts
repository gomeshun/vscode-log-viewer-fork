"use strict";
// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from "vscode";
import * as glob from "glob";

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.workspace.registerTextDocumentContentProvider("log", new LogProvider())
    );

    vscode.workspace.openTextDocument(vscode.Uri.parse("log:///home/berni/.npm/_logs/*.log"))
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

class LogProvider implements vscode.TextDocumentContentProvider {
    async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken) {
        const pattern = uri.fsPath;
        const files = await globPromise(pattern);
        return files.join("\n");
    }
}