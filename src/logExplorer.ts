import * as vscode from "vscode";
import { LogProvider } from "./logProvider";

const openLogResourceCmd = "openLogResource";
const unwatchCmd = "unwatchLogResource";

class LogExplorer implements vscode.TreeDataProvider<string>, vscode.Disposable {

    private readonly disposable: vscode.Disposable;

    public static readonly ViewId: string = "logExplorer";

    private readonly _onDidChange: vscode.EventEmitter<undefined>;

    constructor(private logProvider: LogProvider) {
        this._onDidChange = new vscode.EventEmitter();

        this.disposable = vscode.Disposable.from(
            this._onDidChange,
            vscode.workspace.onDidChangeConfiguration(this._onDidChange.fire)
        );
    }

    public get onDidChangeTreeData() {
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
            const collapsed = this.logProvider.has(vscode.Uri.parse(element))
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

    private toLogUri(pathPattern: string): string {
        //windows paths handling
        if (/^[a-z]:\\/i.test(pathPattern)) {
            //e.g.: C:\folder\*.log -> log:///C:/folder/*.log
            return "log:///" + pathPattern.replace(/\\/, "/");
        } else if (/^[a-z]:\//i.test(pathPattern)) {
            //e.g.: C:/folder/*.log -> log:///C:/folder/*.log
            return "log:///" + pathPattern;
        } else if (/^\\\\/i.test(pathPattern)) {
            //e.g.: \\shared_folder\*.log -> log:///shared_folder/*.log
            return "log://" + pathPattern.replace(/\\/, "/");
        } else {
            //e.g.: /home/folder/*.log -> log:///home/folder/*.log
            return "log://" + pathPattern;
        }
    }

    public getChildren(element?: string) {
        if (element === undefined) {
            const conf = vscode.workspace.getConfiguration("logViewer");
            const watches = conf.get<string[]>("watch");
            if (!watches || !watches.length || typeof watches[0] !== "string") {
                return;
            }
            return watches.map(this.toLogUri);
        } else {
            if (this.logProvider.has(vscode.Uri.parse(element))) {
                return ["unwatch:" + element];
            }
        }
    }

    public dispose() {
        this.disposable.dispose();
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
