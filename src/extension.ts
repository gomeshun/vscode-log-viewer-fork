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

    context.subscriptions.push(
        vscode.commands.registerCommand("openLogResource", async (logUri) => {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse(logUri));
            vscode.window.showTextDocument(doc);
        })
    );

    context.subscriptions.push(
        vscode.workspace.onDidCloseTextDocument(doc => {
            logProvider.unWatch(doc.uri);
        })
    );

    context.subscriptions.push(
        vscode.window.registerTreeDataProvider("logExplorer", new LogExplorer())
    );
}

// this method is called when your extension is deactivated
export function deactivate() {
}

class LogExplorer implements vscode.TreeDataProvider<string>{

    getTreeItem(element: string) {
        const item = new vscode.TreeItem(element, vscode.TreeItemCollapsibleState.None);
        item.command = {
            command: "openLogResource",
            arguments: [element],
            title: element,
            tooltip: element
        };
        return item;
    }

    getChildren(element?: string) {
        if (element === undefined) {
            return ["log:///home/berni/Documentos/src/test/logs/*.log"];
        } else {
            return [];
        }
    }
}