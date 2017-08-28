"use strict";
// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from "vscode";

import LogProvider from "./logProvider";

import logMock from "./logMock";
import { MaxRange } from "./util"

const MyCommands = Object.freeze({
    openLogResource: "openLogResource",
    toggleFollowTail: "toggleFollowTail"
});

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

    const logProvider = new LogProvider();

    context.subscriptions.push(logProvider);
    context.subscriptions.push(
        vscode.workspace.registerTextDocumentContentProvider("log", logProvider)
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(MyCommands.openLogResource, async (logUri) => {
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

    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right)
    context.subscriptions.push(statusBarItem);
    statusBarItem.command = MyCommands.toggleFollowTail;
    statusBarItem.text = "Follow Tail";
    statusBarItem.show();

    let followTail = false;

    context.subscriptions.push(
        vscode.commands.registerCommand(MyCommands.toggleFollowTail, () => {
            followTail = !followTail;
            statusBarItem.text = followTail ? "Don't Follow Tail" : "Follow Tail";
            if (followTail && vscode.window.activeTextEditor) {
                focusTail(vscode.window.activeTextEditor);
            }
        })
    );

    context.subscriptions.push(
        logProvider.onDidChange(uri => {
            if (!followTail) return;
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.uri.toString() === uri.toString()) {
                focusTail(editor);
            }
        })
    );

    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(editor => {
            if (editor && editor.document.uri.scheme === "log") {
                statusBarItem.show();
            } else {
                statusBarItem.hide();
            }
        })
    );

    logMock();
}

// this method is called when your extension is deactivated
export function deactivate() {
}

function focusTail(editor: vscode.TextEditor) {
    const lastLineRange = editor.document.lineAt(editor.document.lineCount - 1).range;
    editor.revealRange(lastLineRange);
}

class LogExplorer implements vscode.TreeDataProvider<string>{

    getTreeItem(element: string) {
        const item = new vscode.TreeItem(element, vscode.TreeItemCollapsibleState.None);
        item.command = {
            command: MyCommands.openLogResource,
            arguments: [element],
            title: element,
            tooltip: element
        };
        return item;
    }

    getChildren(element?: string) {
        if (element === undefined) {
            return ["log:///home/berni/Documentos/src/test/sample-logs/*.log"];
        } else {
            return [];
        }
    }
}