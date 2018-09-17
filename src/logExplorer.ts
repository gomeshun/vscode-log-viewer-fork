import * as vscode from "vscode";
import { LogProvider } from "./logProvider";
import * as config from "./config";
import { toLogUri } from "./logUri";
import * as path from "path";
import { logger } from "./vscodeUtil";

export const openLogResourceCmd = "logviewer.openLogResource";
const unwatchCmd = "logviewer.unwatchLogResource";
const unwatchAllCmd = "logviewer.unwatchAll";

interface Item {
    readonly title?: string;
    readonly pattern: string;
    readonly uri: vscode.Uri;
}

const eyeIconPath = {
    light: path.join(__dirname, "..", "..", "images", "light", "baseline-visibility-24px.svg"),
    dark: path.join(__dirname, "..", "..", "images", "dark", "baseline-visibility-24px.svg"),
};

class LogExplorer implements vscode.TreeDataProvider<Item>, vscode.Disposable {

    private readonly disposable: vscode.Disposable;

    public static readonly ViewId: string = "logExplorer";

    private readonly _onDidChange: vscode.EventEmitter<undefined>;

    constructor(private readonly logProvider: LogProvider) {
        this._onDidChange = new vscode.EventEmitter();

        this.disposable = vscode.Disposable.from(
            this._onDidChange,
            vscode.workspace.onDidChangeConfiguration(() => {
                this.logProvider.unWatchAll(); // ???
                this._onDidChange.fire();
            })
        );
    }

    public get onDidChangeTreeData() {
        return this._onDidChange.event;
    }

    public reload() {
        this._onDidChange.fire();
    }

    public getTreeItem(element: Item) {
        const watching = this.logProvider.has(element.uri);
        const name = element.title || element.pattern;
        const item = new vscode.TreeItem(name);
        if (watching) {
            item.iconPath = eyeIconPath;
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

    public getChildren(element?: Item): Item[] | undefined {
        if (element === undefined) {
            const watches = config.getWatches();
            return watches.map(w => {
                const res: Item = {
                    title: w.title,
                    pattern: w.pattern,
                    uri: toLogUri(w),
                };
                return res;
            });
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
            const _ = await vscode.window.showTextDocument(doc, { preview: false });
        })
    );

    subs.push(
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

    subs.push(
        vscode.commands.registerCommand(unwatchAllCmd, () => {
            logProvider.unWatchAll();
            logExplorer.reload();
        })
    );
}
