import * as vscode from "vscode";
import { LogProvider } from "./logProvider";

const openLogResourceCmd = "openLogResource";
const unwatchCmd = "unwatchLogResource";
const unwatchAllCmd = "unwatchAll";

type WatchConfig = string | {
    title?: string;
    pattern: string;
};

interface WatchItem {
    type: "w";
    title?: string;
    pattern: string;
    uri: vscode.Uri;
}

interface UnWatchItem {
    type: "uw";
    watchItem: WatchItem;
}

type Item = WatchItem | UnWatchItem;

class LogExplorer implements vscode.TreeDataProvider<Item>, vscode.Disposable {

    private readonly disposable: vscode.Disposable;

    public static readonly ViewId: string = "logExplorer";

    private readonly _onDidChange: vscode.EventEmitter<undefined>;

    constructor(private logProvider: LogProvider) {
        this._onDidChange = new vscode.EventEmitter();

        this.disposable = vscode.Disposable.from(
            this._onDidChange,
            vscode.workspace.onDidChangeConfiguration(() => this._onDidChange.fire())
        );
    }

    public get onDidChangeTreeData() {
        return this._onDidChange.event;
    }

    public reload() {
        this._onDidChange.fire();
    }

    public getTreeItem(element: Item) {
        if (element.type === "uw") {
            const item = new vscode.TreeItem("unwatch");
            item.command = {
                command: unwatchCmd,
                arguments: [element.watchItem.uri.toString()],
                title: "unwatch",
                tooltip: "unwatch"
            };
            return item;
        } else {
            const collapsed = this.logProvider.has(element.uri)
                ? vscode.TreeItemCollapsibleState.Expanded
                : undefined;
            const name = element.title || element.pattern;
            const item = new vscode.TreeItem(name, collapsed);
            item.command = {
                command: openLogResourceCmd,
                arguments: [element.uri.toString()],
                title: name,
                tooltip: name
            };
            return item;
        }
    }

    private toLogUri(pattern: string, title?: string): string {
        if (title) {
            return "log:///" + encodeURIComponent(title.replace(/(\.log)?$/, ".log")) +
                "#" + encodeURIComponent(pattern);
        } else {
            const fileUri = vscode.Uri.file(pattern).toString();
            return fileUri.replace(/^file:\/\//, "log://");
        }
    }

    private toWatchItem(wc: WatchConfig): WatchItem | undefined {
        let title;
        let pattern;
        if (typeof wc === "string") {
            pattern = wc;
        } else {
            pattern = wc.pattern;
            title = wc.title;
        }
        if (!pattern) {
            return;
        }
        return {
            type: "w",
            title: title,
            pattern: pattern,
            uri: vscode.Uri.parse(this.toLogUri(pattern, title))
        };
    }

    public getChildren(element?: Item): Item[] | undefined {
        if (element === undefined) {
            const conf = vscode.workspace.getConfiguration("logViewer");
            const watches = conf.get<WatchConfig[]>("watch");
            if (!watches || !watches.length) {
                return;
            }
            const children = [];
            for (const w of watches) {
                const uri = this.toWatchItem(w);
                if (uri) {
                    children.push(uri);
                }
            }
            return children;
        } else if (element.type === "w") {
            if (this.logProvider.has(element.uri)) {
                return [{
                    type: "uw",
                    watchItem: element
                }];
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
        vscode.commands.registerCommand(unwatchCmd, (logUri) => {
            const uri = vscode.Uri.parse(logUri);
            logProvider.unWatch(uri);
            logExplorer.reload();
        })
    );

    subs.push(
        vscode.commands.registerCommand(unwatchAllCmd, () => {
            logProvider.unWatchAll();
            logExplorer.reload();
        })
    );
}
