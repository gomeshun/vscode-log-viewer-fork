"use strict";
// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from "vscode";

import LogProvider from "./logProvider";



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