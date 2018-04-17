import * as vscode from "vscode";
import * as fs from "fs-extra";
import { LogProvider } from "./logProvider";
import { log } from "./vscodeUtil";
import * as path from "path";

const toggleFollowTailCmd = "logviewer.toggleFollowTail";
const clearCmd = "logviewer.clearLogView";
const resetCmd = "logviewer.resetLogView";
const openCurrentFileCmd = "logviewer.openCurrentFile";

interface StatusBarComponent {
    show(): void;
    hide(): void;
}

let _statusBarItemPriority = 0;
interface SimpleStatusBarComponentProps {
    command: string;
    onCommand: () => void;
    text: string;
    tooltip?: string;
}
function simpleStatusBarComponent(
    subs: vscode.Disposable[],
    props: SimpleStatusBarComponentProps): vscode.StatusBarItem {

    const item = vscode.window.createStatusBarItem(undefined, _statusBarItemPriority++);
    subs.push(item);
    item.command = props.command;
    item.text = props.text;
    if (props.tooltip) {
        item.tooltip = props.tooltip;
    }
    subs.push(vscode.commands.registerCommand(props.command, props.onCommand));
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

    //watchings

    function setWatchingInfo(uri: vscode.Uri) {
        const state = logProvider.get(uri);
        if (state && state.lastFileName) {
            watchingInfoItem.text = "$(file-text) " + path.basename(state.lastFileName);
            watchingInfoItem.tooltip = state.lastFileName;
        } else {
            watchingInfoItem.text = "";
            watchingInfoItem.tooltip = "";
        }
    }

    const watchingInfoItem = simpleStatusBarComponent(subs, {
        command: openCurrentFileCmd,
        text: "",
        tooltip: "",
        onCommand: async () => {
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
    });

    //follow tail

    const followTailComponent = new FollowTailStatusBarComponent(subs, toggleFollowTailCmd);

    //reset

    const resetItem = simpleStatusBarComponent(subs, {
        command: resetCmd,
        text: "$(history) Reset",
        onCommand: async () => {
            if (vscode.window.activeTextEditor) {
                const uri = vscode.window.activeTextEditor.document.uri;
                const state = logProvider.get(uri);
                if (state) {
                    state.offset = undefined;
                    logProvider.reload(uri);
                }
            }
        }
    });

    //clear

    const clearItem = simpleStatusBarComponent(subs, {
        command: clearCmd,
        text: "$(x) Clear",
        onCommand: async () => {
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
    });

    //common

    const statusBarItems: StatusBarComponent[] = [followTailComponent, clearItem, resetItem, watchingInfoItem];

    function checkShow(editor: vscode.TextEditor | undefined) {
        if (editor && editor.document.uri.scheme === "log") {
            for (const item of statusBarItems) {
                item.show();
            }
            setWatchingInfo(editor.document.uri);
        } else {
            for (const item of statusBarItems) {
                item.hide();
            }
        }
    }

    checkShow(vscode.window.activeTextEditor);

    subs.push(vscode.window.onDidChangeActiveTextEditor(checkShow));

    subs.push(
        logProvider.onDidChange(uri => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                return;
            }
            if (editor.document.uri.toString() === uri.toString()) {
                setWatchingInfo(uri);
                followTailComponent.refresh();
            }
        })
    );
}
