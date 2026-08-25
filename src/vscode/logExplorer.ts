import * as path from "node:path";
import * as vscode from "vscode";
import type { WatchEntry } from "../common/config";
import type { Logger } from "../common/logger";
import type { ConfigService } from "./config";
import { EventType, type LogWatchProvider } from "./logProvider";
import { fromLogUri, LogViewerSchema, toLogUri } from "./logUri";

export const openLogResourceCmd = "logviewer.openLogResource";
export const unwatchCmd = "logviewer.unwatchLogResource";
export const addFileToWatchCmd = "logviewer.addFileToWatch";
export const renameWatchTitleCmd = "logviewer.renameWatchTitle";
export const renameGroupCmd = "logviewer.renameGroup";
export const removeWatchCmd = "logviewer.removeWatch";
export const removeGroupCmd = "logviewer.removeGroup";
const unwatchAllCmd = "logviewer.unwatchAll";

interface GroupItem {
    readonly id: string;
    readonly kind: "group";
    readonly parent: GroupItem | undefined;
    readonly name: string;
    readonly groupPath: readonly string[];
    readonly items: Item[];
}

interface WatchItem {
    readonly kind: "watch";
    readonly parent: GroupItem | undefined;
    readonly title?: string;
    readonly pattern: string | string[];
    readonly uri: vscode.Uri;
}

export type Item = GroupItem | WatchItem;

function toItem(entry: WatchEntry, parent: GroupItem | undefined, accIds: Set<string>): Item {
    if (entry.kind === "group") {
        const items: Item[] = [];
        const groupPath = parent == null ? [entry.groupName] : [...parent.groupPath, entry.groupName];
        const groupItem: GroupItem = {
            id: parent == null ? entry.groupName : `${parent.id}.${entry.groupName}`,
            kind: "group",
            parent,
            name: entry.groupName,
            groupPath,
            items,
        };
        accIds.add(groupItem.id);
        for (const x of entry.watches) {
            items.push(toItem(x, groupItem, accIds));
        }
        return groupItem;
    } else {
        return {
            kind: "watch",
            parent,
            pattern: entry.pattern,
            title: entry.title,
            uri: toLogUri(entry),
        };
    }
}

class LogExplorer implements vscode.TreeDataProvider<Item>, vscode.Disposable {
    private readonly disposable: vscode.Disposable;

    public static readonly ViewId: string = "logExplorer";

    private readonly _onDidChange: vscode.EventEmitter<undefined>;

    private rootItems: Item[] = [];

    constructor(
        private readonly logProvider: LogWatchProvider,
        private readonly configSvc: ConfigService,
        private readonly expandedIds: Set<string>,
    ) {
        this._onDidChange = new vscode.EventEmitter();

        this.disposable = vscode.Disposable.from(
            this._onDidChange,
            configSvc.onChange(() => {
                this.reload();
            }),
            logProvider.onChange(e => {
                if (e.type === EventType.Start || e.type === EventType.Stop) {
                    this.reload();
                }
            }),
        );

        this.updateItems();
    }

    private updateItems() {
        const validIds = new Set<string>();
        this.rootItems = this.configSvc.getWatches().map(x => toItem(x, undefined, validIds));
        for (const id of this.expandedIds.values()) {
            if (!validIds.has(id)) {
                this.expandedIds.delete(id);
            }
        }
    }

    public get onDidChangeTreeData() {
        return this._onDidChange.event;
    }

    private reload() {
        this.updateItems();
        this._onDidChange.fire(undefined);
    }

    public getTreeItem(element: Item) {
        if (element.kind === "group") {
            const item = new vscode.TreeItem(
                element.name,
                this.expandedIds.has(element.id)
                    ? vscode.TreeItemCollapsibleState.Expanded
                    : vscode.TreeItemCollapsibleState.Collapsed,
            );
            item.id = element.id;
            item.contextValue = "group";
            return item;
        } else {
            const watching = this.logProvider.isWatching(element.uri);
            let name: string;
            if (element.title != null) {
                name = element.title;
            } else if (Array.isArray(element.pattern)) {
                name = element.pattern.join(",");
            } else {
                name = element.pattern;
            }
            const item = new vscode.TreeItem(name);
            if (watching) {
                item.iconPath = new vscode.ThemeIcon("eye");
                item.contextValue = "watching";
            } else {
                item.iconPath = undefined; //vscode.ThemeIcon.File;
                item.contextValue = "watch";
            }
            item.command = {
                command: openLogResourceCmd,
                arguments: [element.uri],
                title: name,
                tooltip: name,
            };
            return item;
        }
    }

    public getParent(element: Item): GroupItem | undefined {
        return element.parent;
    }

    public getChildren(element?: Item): Item[] | undefined {
        if (element === undefined) {
            return this.rootItems;
        } else if (element.kind === "group") {
            return element.items;
        }
        return;
    }

    public dispose() {
        this.disposable.dispose();
    }
}

class LogExplorerDropController implements vscode.TreeDragAndDropController<Item>, vscode.Disposable {
    public readonly dropMimeTypes = ["text/uri-list", "files"];
    public readonly dragMimeTypes: string[] = [];

    constructor(
        private readonly configSvc: ConfigService,
    ) {}

    public dispose(): void {}

    public async handleDrop(target: Item | undefined, dataTransfer: vscode.DataTransfer): Promise<void> {
        const uris = await extractDroppedFileUris(dataTransfer);

        if (uris.length === 0) {
            return;
        }

        const allowedExtensions = new Set(this.configSvc.getAllowedAddFileExtensions());
        const groupPath = getTargetGroupPath(target);

        let added = 0;
        let skipped = 0;
        for (const uri of uris) {
            const fileExt = path.extname(uri.fsPath).toLowerCase();
            if (allowedExtensions.size > 0 && !allowedExtensions.has(fileExt)) {
                skipped += 1;
                continue;
            }

            const result = await this.configSvc.addFileWatch(uri, groupPath);
            if (result === "added") {
                added += 1;
            } else {
                skipped += 1;
            }
        }

        if (added > 0) {
            void vscode.window.showInformationMessage(
                skipped > 0
                    ? `Added ${added} file(s) to Log Viewer from drag and drop. Skipped ${skipped}.`
                    : `Added ${added} file(s) to Log Viewer from drag and drop.`,
            );
            return;
        }

        if (skipped > 0) {
            void vscode.window.showInformationMessage("No dropped files were added to Log Viewer.");
        }
    }
}

async function extractDroppedFileUris(dataTransfer: vscode.DataTransfer): Promise<vscode.Uri[]> {
    const uris = new Map<string, vscode.Uri>();

    const uriListItem = dataTransfer.get("text/uri-list");
    if (uriListItem != null) {
        const text = await uriListItem.asString();
        for (const value of parseUriList(text)) {
            try {
                const uri = vscode.Uri.parse(value);
                if (uri.scheme === "file") {
                    uris.set(uri.toString(), uri);
                }
            } catch {
                // Ignore malformed values from external drag sources.
            }
        }
    }

    dataTransfer.forEach(item => {
        const file = (item as unknown as { asFile?: () => { uri?: vscode.Uri } | undefined }).asFile?.();
        if (file?.uri != null && file.uri.scheme === "file") {
            uris.set(file.uri.toString(), file.uri);
        }
    });

    return Array.from(uris.values());
}

function getTargetGroupPath(target: Item | undefined): readonly string[] | undefined {
    if (target == null) {
        return undefined;
    }
    if (target.kind === "group") {
        return target.groupPath;
    }
    return target.parent?.groupPath;
}

function parseUriList(value: string): string[] {
    return value
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => line.length > 0 && !line.startsWith("#"));
}

export interface LogExplorerTestHandles {
    treeDataProvider: vscode.TreeDataProvider<Item>;
    treeView: vscode.TreeView<Item>;
}

export function registerLogExplorer(
    logProvider: LogWatchProvider,
    subs: vscode.Disposable[],
    configSvc: ConfigService,
    logger: Logger,
    workspaceState: vscode.Memento,
): LogExplorerTestHandles {
    const expandedIdsStateKey = LogExplorer.ViewId + ".expandedIds";
    const expandedIds = new Set<string>(
        (() => {
            const json = workspaceState.get<string>(expandedIdsStateKey);
            if (json != null) {
                try {
                    return JSON.parse(json) as string[];
                } catch {
                    logger.error(`${expandedIdsStateKey}: failed to deserialize "${json}"`);
                }
            }
            return null;
        })(),
    );
    const logExplorer = new LogExplorer(logProvider, configSvc, expandedIds);
    subs.push(logExplorer);

    const dragAndDropController = new LogExplorerDropController(configSvc);
    subs.push(dragAndDropController);

    const treeView = vscode.window.createTreeView(LogExplorer.ViewId, {
        treeDataProvider: logExplorer,
        showCollapseAll: true,
        dragAndDropController,
    });

    subs.push(treeView);

    let updateStateHandle: NodeJS.Timeout | undefined;
    const queueStateUpdate = () => {
        clearTimeout(updateStateHandle);
        updateStateHandle = setTimeout(() => {
            const json = JSON.stringify(Array.from(expandedIds.values()));
            void workspaceState.update(expandedIdsStateKey, json);
        }, 250);
    };
    treeView.onDidCollapseElement(e => {
        if (e.element.kind === "group") {
            expandedIds.delete(e.element.id);
            queueStateUpdate();
        }
    });
    treeView.onDidExpandElement(e => {
        if (e.element.kind === "group") {
            expandedIds.add(e.element.id);
            queueStateUpdate();
        }
    });

    const descUnknown = (x: unknown): string => {
        if (typeof x === "string") {
            return x;
        }
        const s = String(x);
        if (s !== "[object Object]") {
            return s;
        }
        try {
            return JSON.stringify(s);
        } catch {
            return s;
        }
    };

    const toFileUris = (value: unknown): vscode.Uri[] => {
        if (value instanceof vscode.Uri) {
            return [value];
        }
        if (Array.isArray(value)) {
            return value.filter((item): item is vscode.Uri => item instanceof vscode.Uri);
        }
        return [];
    };

    subs.push(
        vscode.commands.registerCommand(addFileToWatchCmd, async (value: unknown) => {
            const uris = toFileUris(value);
            if (uris.length === 0) {
                logger.error(`unexpected argument type for "${addFileToWatchCmd}": ${descUnknown(value)}`);
                return;
            }

            const allowedExtensions = new Set(configSvc.getAllowedAddFileExtensions());
            let added = 0;
            let skipped = 0;

            for (const uri of uris) {
                if (uri.scheme !== "file") {
                    skipped += 1;
                    continue;
                }

                const fileExt = path.extname(uri.fsPath).toLowerCase();
                if (allowedExtensions.size > 0 && !allowedExtensions.has(fileExt)) {
                    const selection = await vscode.window.showWarningMessage(
                        `"${path.basename(uri.fsPath)}" is not included in logViewer.addFileExtensions.`,
                        "Add anyway",
                        "Open setting",
                        "Skip",
                    );
                    if (selection === "Open setting") {
                        await vscode.commands.executeCommand(
                            "workbench.action.openSettings",
                            "logViewer.addFileExtensions",
                        );
                        skipped += 1;
                        continue;
                    }
                    if (selection !== "Add anyway") {
                        skipped += 1;
                        continue;
                    }
                }

                const result = await configSvc.addFileWatch(uri);
                if (result === "added") {
                    added += 1;
                } else {
                    skipped += 1;
                }
            }

            if (added > 0) {
                void vscode.window.showInformationMessage(
                    skipped > 0
                        ? `Added ${added} file(s) to Log Viewer. Skipped ${skipped}.`
                        : `Added ${added} file(s) to Log Viewer.`,
                );
            } else if (skipped > 0) {
                void vscode.window.showInformationMessage("No files were added to Log Viewer.");
            }
        }),
    );

    subs.push(
        vscode.commands.registerCommand(renameWatchTitleCmd, async (value: unknown) => {
            let uri: vscode.Uri | undefined;
            if (value instanceof vscode.Uri) {
                uri = value;
            } else if ((value as { uri?: unknown })?.uri instanceof vscode.Uri) {
                uri = (value as { uri: vscode.Uri }).uri;
            }

            if (uri == null) {
                logger.error(`unexpected argument type for "${renameWatchTitleCmd}": ${descUnknown(value)}`);
                return;
            }

            const watch = fromLogUri(uri);
            const nextTitle = await vscode.window.showInputBox({
                prompt: "Set a display name for this watch",
                placeHolder: "Leave empty to use the pattern as the display name",
                value: watch.title ?? "",
                ignoreFocusOut: true,
            });

            if (nextTitle === undefined) {
                return;
            }

            const normalizedTitle = nextTitle.trim() || undefined;
            const updated = await configSvc.renameWatchTitle(watch.pattern, watch.workspaceName, normalizedTitle);
            if (!updated) {
                void vscode.window.showWarningMessage("The selected watch could not be updated.");
                return;
            }

            void vscode.window.showInformationMessage(
                normalizedTitle == null
                    ? "Cleared the custom watch title."
                    : `Updated the watch title to "${normalizedTitle}".`,
            );
        }),
    );

    subs.push(
        vscode.commands.registerCommand(renameGroupCmd, async (value: unknown) => {
            if ((value as { kind?: unknown })?.kind !== "group") {
                logger.error(`unexpected argument type for "${renameGroupCmd}": ${descUnknown(value)}`);
                return;
            }

            const group = value as GroupItem;
            const nextName = await vscode.window.showInputBox({
                prompt: "Rename this watch group",
                value: group.name,
                ignoreFocusOut: true,
                validateInput: input => {
                    return input.trim().length === 0 ? "Group name cannot be empty." : undefined;
                },
            });

            if (nextName === undefined) {
                return;
            }

            const normalizedName = nextName.trim();
            if (normalizedName === group.name) {
                return;
            }

            const updated = await configSvc.renameGroup(group.groupPath, normalizedName);
            if (!updated) {
                void vscode.window.showWarningMessage("The selected group could not be updated.");
                return;
            }

            void vscode.window.showInformationMessage(`Renamed the group to "${normalizedName}".`);
        }),
    );

    subs.push(
        vscode.commands.registerCommand(removeWatchCmd, async (value: unknown) => {
            let uri: vscode.Uri | undefined;
            if (value instanceof vscode.Uri) {
                uri = value;
            } else if ((value as { uri?: unknown })?.uri instanceof vscode.Uri) {
                uri = (value as { uri: vscode.Uri }).uri;
            }

            if (uri == null) {
                logger.error(`unexpected argument type for "${removeWatchCmd}": ${descUnknown(value)}`);
                return;
            }

            const watch = fromLogUri(uri);
            const confirmed = await vscode.window.showWarningMessage(
                `Remove "${watch.title ?? (Array.isArray(watch.pattern) ? watch.pattern.join(",") : watch.pattern)}" from Log Viewer?`,
                { modal: true },
                "Remove",
            );
            if (confirmed !== "Remove") {
                return;
            }

            const updated = await configSvc.removeWatch(watch.pattern, watch.workspaceName);
            if (!updated) {
                void vscode.window.showWarningMessage("The selected watch could not be removed.");
                return;
            }

            logProvider.stopWatch(uri);
            void vscode.window.showInformationMessage("Removed the watch from Log Viewer.");
        }),
    );

    subs.push(
        vscode.commands.registerCommand(removeGroupCmd, async (value: unknown) => {
            if ((value as { kind?: unknown })?.kind !== "group") {
                logger.error(`unexpected argument type for "${removeGroupCmd}": ${descUnknown(value)}`);
                return;
            }

            const group = value as GroupItem;
            const confirmed = await vscode.window.showWarningMessage(
                `Remove group "${group.name}" and all watches inside it from Log Viewer?`,
                { modal: true },
                "Remove",
            );
            if (confirmed !== "Remove") {
                return;
            }

            const updated = await configSvc.removeGroup(group.groupPath);
            if (!updated) {
                void vscode.window.showWarningMessage("The selected group could not be removed.");
                return;
            }

            logProvider.stopAllWatches();
            void vscode.window.showInformationMessage("Removed the group from Log Viewer.");
        }),
    );

    subs.push(
        vscode.commands.registerCommand(openLogResourceCmd, async (logUri: unknown) => {
            let uri: vscode.Uri;
            if (logUri instanceof vscode.Uri) {
                uri = logUri;
            } else if (typeof logUri === "string") {
                uri = vscode.Uri.parse(logUri);
            } else {
                logger.error(`unexpected argument type for "${openLogResourceCmd}": ${descUnknown(logUri)}`);
                return;
            }
            await logProvider.startWatch(uri, true);
            const doc = await vscode.workspace.openTextDocument(uri);
            await vscode.window.showTextDocument(doc, { preview: false });
        }),
    );

    subs.push(
        vscode.commands.registerCommand(unwatchCmd, (x: unknown) => {
            let uri: vscode.Uri;
            if (x == null) {
                const editor = vscode.window.activeTextEditor;
                if (editor == null || editor.document.uri.scheme !== LogViewerSchema) {
                    return;
                }
                uri = editor.document.uri;
            } else if (typeof x === "string") {
                uri = vscode.Uri.parse(x);
            } else if ((x as { uri: vscode.Uri }).uri instanceof vscode.Uri) {
                uri = (x as { uri: vscode.Uri }).uri;
            } else {
                logger.error(`"${unwatchCmd}": unexpected argument ${descUnknown(x)}`);
                return;
            }
            logProvider.stopWatch(uri);
        }),
    );

    subs.push(
        vscode.commands.registerCommand(unwatchAllCmd, () => {
            logProvider.stopAllWatches();
        }),
    );

    return {
        treeView: treeView,
        treeDataProvider: logExplorer,
    };
}
