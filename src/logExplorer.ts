import * as vscode from "vscode";
import { LogProvider } from "./logProvider";

const openLogResourceCmd = "openLogResource";

class LogExplorer implements vscode.TreeDataProvider<string> {

    public static readonly ViewId: string = "logExplorer";

    get onDidChangeTreeData() {
        return vscode.workspace.onDidChangeConfiguration as vscode.Event<undefined>;
    }

    public getTreeItem(element: string) {
        const item = new vscode.TreeItem(element, vscode.TreeItemCollapsibleState.None);
        item.command = {
            command: openLogResourceCmd,
            arguments: [element],
            title: element,
            tooltip: element
        };
        return item;
    }

    public getChildren(element?: string) {
        if (element === undefined) {
            const conf = vscode.workspace.getConfiguration("logViewer");
            const watches = conf.get<string[]>("watch");
            if (!watches || !watches.length || typeof watches[0] !== "string") {
                return;
            }
            return watches.map(w => {
                //windows paths handling
                if (/^[a-z]:\\/i.test(w)) {
                    return "log:///" + w.replace(/\\/, "/");
                } else if (/^[a-z]:\//i.test(w)) {
                    return "log:///" + w;
                } else if (/^\\\\/i.test(w)) {
                    return "log://" + w.replace(/\\/, "/");
                } else {
                    return "log://" + w;
                }
            });
        }
    }
}

export function register(logProvider: LogProvider, subs: vscode.Disposable[]) {

    subs.push(
        vscode.window.registerTreeDataProvider(LogExplorer.ViewId, new LogExplorer())
    );

    subs.push(
        vscode.commands.registerCommand(openLogResourceCmd, async (logUri) => {
            const uri = vscode.Uri.parse(logUri);
            logProvider.reload(uri);
            const doc = await vscode.workspace.openTextDocument(uri);
            vscode.window.showTextDocument(doc);
        })
    );
}
