import * as vscode from "vscode";
import { LogProvider } from "./logProvider";
import * as config from "./config";
import { toLogUri } from "./logUri";
import * as path from "path";
import { logger } from "./vscodeUtil";

export const openLogResourceCmd = "logviewer.openLogResource";
const unwatchCmd = "logviewer.unwatchLogResource";
const unwatchAllCmd = "logviewer.unwatchAll";

interface GroupItem {
    readonly name: string;
    readonly watches: WatchItem[];
}

interface WatchItem {
    readonly title?: string;
    readonly pattern: string;
    readonly uri: vscode.Uri;
}

type Item = GroupItem | WatchItem;

function isGroupItem(item: Item): item is GroupItem {
    return "name" in item && typeof item.name === "string"
        && "watches" in item && Array.isArray(item.watches);
}

class LogExplorer implements vscode.TreeDataProvider<Item>, vscode.Disposable {

    private readonly disposable: vscode.Disposable;

    public static readonly ViewId: string = "logExplorer";

    private readonly _onDidChange: vscode.EventEmitter<undefined>;

    private readonly eyeIconPath: Readonly<{ light: string, dark: string }>;

    constructor(private readonly logProvider: LogProvider, context: vscode.ExtensionContext) {
        this._onDidChange = new vscode.EventEmitter();

        this.disposable = vscode.Disposable.from(
            this._onDidChange,
            vscode.workspace.onDidChangeConfiguration(() => {
                this.logProvider.unWatchAll(); // ???
                this._onDidChange.fire();
            })
        );

        this.eyeIconPath = {
            light: path.join(context.extensionPath, "images", "light", "baseline-visibility-24px.svg"),
            dark: path.join(context.extensionPath, "images", "dark", "baseline-visibility-24px.svg"),
        };
    }

    public get onDidChangeTreeData() {
        return this._onDidChange.event;
    }

    public reload() {
        this._onDidChange.fire();
    }

    public getTreeItem(element: Item) {
        if (isGroupItem(element)) {
            return new vscode.TreeItem(element.name, vscode.TreeItemCollapsibleState.Expanded);
        } else {
            const watching = this.logProvider.has(element.uri);
            const name = element.title || element.pattern;
            const item = new vscode.TreeItem(name);
            if (watching) {
                item.iconPath = this.eyeIconPath;
                item.contextValue = "watching";
            } else {
                item.iconPath = undefined; //vscode.ThemeIcon.File;
                item.contextValue = undefined;
            }
            item.command = {
                command: openLogResourceCmd,
                arguments: [element.uri.toString()],
                title: name,
                tooltip: name
            };
            return item;
        }
    }

    public getChildren(element?: Item): Item[] | undefined {
        if (element === undefined) {
            // root
            const watches = config.getWatches();
            const items: Item[] = [];
            const groups: Record<string, WatchItem[]> = {};
            for (const w of watches) {
                const watchItem: WatchItem = {
                    title: w.title,
                    pattern: w.pattern,
                    uri: toLogUri(w),
                };
                if (w.groupName) {
                    let group = groups[w.groupName];
                    if (!group) {
                        group = [];
                        groups[w.groupName] = group;
                    }
                    group.push(watchItem);
                } else {
                    items.push(watchItem);
                }
            }

            for (const groupName of Object.keys(groups)) {
                items.push({
                    name: groupName,
                    watches: groups[groupName],
                });
            }
            return items;
        } else if (isGroupItem(element)) {
            return element.watches;
        }
    }

    public dispose() {
        this.disposable.dispose();
    }
}

export function register(logProvider: LogProvider, context: vscode.ExtensionContext) {

    const logExplorer = new LogExplorer(logProvider, context);

    context.subscriptions.push(logExplorer);
    context.subscriptions.push(
        vscode.window.registerTreeDataProvider(LogExplorer.ViewId, logExplorer)
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(openLogResourceCmd, async (logUri) => {
            const uri = vscode.Uri.parse(logUri);
            logProvider.reload(uri);
            const doc = await vscode.workspace.openTextDocument(uri);
            logExplorer.reload();
            const _ = await vscode.window.showTextDocument(doc, { preview: false });
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(unwatchCmd, (x) => {
            let uri: vscode.Uri;
            if (typeof x === "string") {
                uri = vscode.Uri.parse(x);
            } else if (x.uri instanceof vscode.Uri) {
                uri = x.uri;
            } else {
                return;
            }
            logProvider.unWatch(uri);
            logExplorer.reload();
        })
    );

    context.subscriptions.push(
        vscode.commands.registerCommand(unwatchAllCmd, () => {
            logProvider.unWatchAll();
            logExplorer.reload();
        })
    );
}
