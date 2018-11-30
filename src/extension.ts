// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from "vscode";

import { LogProvider } from "./logProvider";
import * as logExplorer from "./logExplorer";
import * as statusBarItems from "./statusBarItems";
import * as logMock from "./logMock";
import { checkRgPath } from "./rgUtil";
import { setDevEnv, isDevEnv, logger } from "./vscodeUtil";
import * as path from "path";

// this method is called when your extension is activated
// your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
    // HACK
    const extDirName = path.basename(context.extensionPath);
    if (extDirName === "log-viewer" || extDirName === "vscode-log-viewer") {
        setDevEnv(true);
    } else {
        setDevEnv(false);
    }

    const logProvider = new LogProvider();

    context.subscriptions.push(logProvider);
    context.subscriptions.push(
        vscode.workspace.registerTextDocumentContentProvider("log", logProvider)
    );

    context.subscriptions.push(
        vscode.workspace.onDidCloseTextDocument(doc => {
            if (doc.uri.scheme === "log") {
                logProvider.unWatch(doc.uri);
            }
        })
    );

    statusBarItems.register(logProvider, context.subscriptions);

    logExplorer.register(logProvider, context.subscriptions);

    context.subscriptions.push(logger);

    if (isDevEnv()) {
        checkRgPath().then(found => {
            if (!found) {
                vscode.window.showWarningMessage("rg could not be found");
            } else {
                vscode.window.showInformationMessage("rg found");
            }
        });
    }

    if (isDevEnv()) {
        // logMock.start();
    }
}

// this method is called when your extension is deactivated
export function deactivate() { }
