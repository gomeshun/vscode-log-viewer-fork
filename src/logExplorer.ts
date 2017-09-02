import * as vscode from "vscode";
import { LogProvider } from "./logProvider";

const openLogResourceCmd = "openLogResource";
const unwatchCmd = "unwatchLogResource";

class LogExplorer implements vscode.TreeDataProvider<string>, vscode.Disposable {

    private readonly disposables = new Array<vscode.Disposable>();

    public static readonly ViewId: string = "logExplorer";

    private readonly _onDidChange: vscode.EventEmitter<undefined>;

    constructor(private logProvider: LogProvider) {
        this._onDidChange = new vscode.EventEmitter();
        this.disposables.push(this._onDidChange);
        this.disposables.push(
            vscode.workspace.onDidChangeConfiguration(() => this._onDidChange.fire())
        );
    }

    get onDidChangeTreeData() {
        //return vscode.workspace.onDidChangeConfiguration as vscode.Event<undefined>;
        return this._onDidChange.event;
    }

    public reload() {
        this._onDidChange.fire();
    }

    public getTreeItem(element: string) {
        if (element.startsWith("unwatch:")) {
            const item = new vscode.TreeItem("unwatch");
            item.command = {
                command: unwatchCmd,
                arguments: [element.replace(/^unwatch:/, "")],
                title: "unwatch",
                tooltip: "unwatch"
            };
            return item;
        } else {
            const collapsed = this.logProvider.watchedUris.has(vscode.Uri.parse(element).toString())
                ? vscode.TreeItemCollapsibleState.Expanded
                : undefined;
            const item = new vscode.TreeItem(element, collapsed);
            item.command = {
                command: openLogResourceCmd,
                arguments: [element],
                title: element,
                tooltip: element
            };
            return item;
        }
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
        } else {
            if (this.logProvider.watchedUris.has(vscode.Uri.parse(element).toString())) {
                return ["unwatch:" + element];
            }
        }
    }

    public dispose() {
        this._onDidChange.dispose();
    }
}

export function register(logProvider: LogProvider, subs: vscode.Disposable[]) {

    const logExplorer = new LogExplorer(logProvider);
    subs.push(logExplorer);
    subs.push(
        vscode.window.registerTreeDataProvider(LogExplorer.ViewId, logExplorer)
    );

    subs.push(
        vscode.commands.registerCommand(openLogResourceCmd, async (logUri) => {
            const uri = vscode.Uri.parse(logUri);
            logProvider.reload(uri);
            const doc = await vscode.workspace.openTextDocument(uri);
            logExplorer.reload();
            vscode.window.showTextDocument(doc);
        })
    );

    subs.push(
        vscode.commands.registerCommand(unwatchCmd, async (logUri) => {
            const uri = vscode.Uri.parse(logUri);
            logProvider.unWatch(uri);
            logExplorer.reload();
        })
    );
}
