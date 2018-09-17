import * as vscode from "vscode";
import * as fs from "fs-extra";
import { LogProvider, WatchState } from "./logProvider";
import * as path from "path";
import { openLogResourceCmd } from "./logExplorer";
import { getConfig } from "./config";
import { fromLogUri } from "./logUri";

const toggleFollowTailCmd = "logviewer.toggleFollowTail";
const clearCmd = "logviewer.clearLogView";
const resetCmd = "logviewer.resetLogView";
const openCurrentFileCmd = "logviewer.openCurrentFile";
const openLastChangedCmd = "logviewer.openLastChanged";

interface StatusBarComponent {
    show(): void;
    hide(): void;
}

let _statusBarItemPriority = 0;

interface SimpleStatusBarComponentProps {
    command?: {
        name: string;
        action: () => void;
    };
    text: string;
    tooltip?: string;
}

function simpleStatusBarComponent(
    subs: vscode.Disposable[],
    props: SimpleStatusBarComponentProps): vscode.StatusBarItem {
    const item = vscode.window.createStatusBarItem(undefined, _statusBarItemPriority++);
    subs.push(item);
    item.text = props.text;
    if (props.tooltip) {
        item.tooltip = props.tooltip;
    }
    if (props.command) {
        item.command = props.command.name;
        subs.push(vscode.commands.registerCommand(props.command.name, props.command.action));
    }
    return item;
}

class FollowTailStatusBarComponent implements StatusBarComponent {
    private followTail = true;
    private readonly item: vscode.StatusBarItem;
    constructor(subs: vscode.Disposable[], commandName: string) {
        this.onCommand = this.onCommand.bind(this);
        this.onDidChangeTextEditorVisibleRanges = this.onDidChangeTextEditorVisibleRanges.bind(this);

        this.item = vscode.window.createStatusBarItem(undefined, _statusBarItemPriority++);
        subs.push(this.item);
        this.item.command = commandName;
        subs.push(vscode.commands.registerCommand(commandName, this.onCommand));
        subs.push(vscode.window.onDidChangeTextEditorVisibleRanges(this.onDidChangeTextEditorVisibleRanges));
    }

    public show(): void {
        this.refresh();
        this.item.show();
    }
    public hide(): void {
        this.item.hide();
    }

    public refresh() {
        this.item.text = this.followTail ? "$(flame) Don't Follow Tail" : "$(pulse) Follow Tail";

        if (this.followTail && vscode.window.activeTextEditor) {
            const editor = vscode.window.activeTextEditor;
            const lastLineRange = editor.document.lineAt(editor.document.lineCount - 1).range;
            editor.revealRange(lastLineRange);
        }
    }

    private setFollowTail(value: boolean) {
        if (value === this.followTail) {
            return;
        }
        this.followTail = value;
        this.refresh();
    }

    private onCommand() {
        this.setFollowTail(!this.followTail);
    }

    private onDidChangeTextEditorVisibleRanges(e: vscode.TextEditorVisibleRangesChangeEvent) {
        if (e.textEditor !== vscode.window.activeTextEditor) {
            return;
        }
        if (e.visibleRanges.length) {
            const lastLine = e.visibleRanges[e.visibleRanges.length - 1].end.line;
            const lastDocLine = e.textEditor.document.lineCount - 1;
            if (lastLine < lastDocLine) {
                this.setFollowTail(false);
            } else {
                this.setFollowTail(true);
            }
        }
    }
}

//icons in https://octicons.github.com/

export function register(logProvider: LogProvider, subs: vscode.Disposable[]) {

    // watch info
    function setWatchingInfo(state: WatchState | undefined) {
        if (state && state.lastFileName) {
            watchingInfoItem.text = "$(file-text) " + path.basename(state.lastFileName);
            watchingInfoItem.tooltip = state.lastFileName;
        } else {
            watchingInfoItem.text = "";
            watchingInfoItem.tooltip = "";
        }
    }

    const watchingInfoItem = simpleStatusBarComponent(subs, {
        text: "",
        tooltip: "",
        command: {
            name: openCurrentFileCmd,
            action: async () => {
                const activeEditor = vscode.window.activeTextEditor;
                if (!activeEditor) { return; }
                const logUri = activeEditor.document.uri;
                if (logUri.scheme !== "log") { return; }
                const state = logProvider.get(logUri);
                if (state && state.lastFileName) {
                    const doc = await vscode.workspace.openTextDocument(state.lastFileName);
                    const _ = await vscode.window.showTextDocument(doc);
                }
            }
        }
    });

    // last changed watch

    let lastChangedUri: vscode.Uri | undefined;
    const lastChangeItem = simpleStatusBarComponent(subs, {
        text: "",
        command: {
            name: openLastChangedCmd,
            action: () => {
                lastChangeItem.hide();
                if (lastChangedUri) {
                    vscode.commands.executeCommand(openLogResourceCmd, [lastChangedUri.toString()]);
                }
            }
        }
    });

    //follow tail

    const followTailComponent = new FollowTailStatusBarComponent(subs, toggleFollowTailCmd);

    //reset

    const resetItem = simpleStatusBarComponent(subs, {
        text: "$(history) Reset",
        command: {
            name: resetCmd,
            action: async () => {
                if (vscode.window.activeTextEditor) {
                    const uri = vscode.window.activeTextEditor.document.uri;
                    const state = logProvider.get(uri);
                    if (state) {
                        state.offset = undefined;
                        logProvider.reload(uri);
                    }
                }
            }
        }
    });

    //clear

    const clearItem = simpleStatusBarComponent(subs, {
        text: "$(x) Clear",
        command: {
            name: clearCmd,
            action: async () => {
                if (vscode.window.activeTextEditor) {
                    const uri = vscode.window.activeTextEditor.document.uri;
                    const state = logProvider.get(uri);
                    if (state && state.lastFileName) {
                        const stat = await fs.stat(state.lastFileName);
                        state.offset = stat.size;
                        logProvider.reload(uri);
                    }
                }
            }
        }
    });

    // common

    // log file contextual items
    const statusBarItems: StatusBarComponent[] = [followTailComponent, clearItem, resetItem, watchingInfoItem];

    function checkShow(editor: vscode.TextEditor | undefined) {
        if (editor && editor.document.uri.scheme === "log") {
            for (const item of statusBarItems) {
                item.show();
            }
            setWatchingInfo(logProvider.get(editor.document.uri));
        } else {
            for (const item of statusBarItems) {
                item.hide();
            }
        }
    }

    checkShow(vscode.window.activeTextEditor);

    subs.push(vscode.window.onDidChangeActiveTextEditor(checkShow));

    subs.push(
        logProvider.onChange(change => {
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.uri.toString() === change.uri.toString()) {
                setWatchingInfo(change);
                followTailComponent.refresh();
            }

            if (getConfig("showStatusBarItemOnChange")) {
                lastChangedUri = change.uri;
                const watch = fromLogUri(change.uri);
                lastChangeItem.text = watch.title || watch.pattern;
                lastChangeItem.tooltip = change.lastChangedOn.toString();
                lastChangeItem.show();
            } else {
                lastChangeItem.hide();
            }
        })
    );
}
