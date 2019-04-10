// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from "vscode";

// import * as logMock from "./logMock";
import { checkRgPath } from "./rgUtil";
import { setDevEnv, isDevEnv, logger } from "./vscodeUtil";
import * as path from "path";
import { registerConfigService } from "./config";
import { registerLogProvider } from "./logProvider";
import { registerStatusBarItems } from "./statusBarItems";
import { registerLogExplorer as registerLogExplorer } from "./logExplorer";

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

    const subs = context.subscriptions;

    const configSvc = registerConfigService(subs);
    const logProvider = registerLogProvider(subs, configSvc);
    registerStatusBarItems(logProvider, subs, configSvc);
    registerLogExplorer(logProvider, context, configSvc);

    subs.push(logger);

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
