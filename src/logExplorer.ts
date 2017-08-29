import * as vscode from "vscode";

const openLogResourceCmd = "openLogResource";

class LogExplorer implements vscode.TreeDataProvider<string>{

    static readonly ViewId: string = "logExplorer"

    getTreeItem(element: string) {
        const item = new vscode.TreeItem(element, vscode.TreeItemCollapsibleState.None);
        item.command = {
            command: openLogResourceCmd,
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

export function register(subs: vscode.Disposable[]) {

    subs.push(
        vscode.window.registerTreeDataProvider(LogExplorer.ViewId, new LogExplorer())
    );

    subs.push(
        vscode.commands.registerCommand(openLogResourceCmd, async (logUri) => {
            const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse(logUri));
            vscode.window.showTextDocument(doc);
        })
    );
}