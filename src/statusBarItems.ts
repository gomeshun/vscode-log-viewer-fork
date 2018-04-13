import * as vscode from "vscode";
import * as fs from "fs-extra";
import { LogProvider } from "./logProvider";
import { log } from "./vscodeUtil";
import * as path from "path";

const toggleFollowTailCmd = "logviewer.toggleFollowTail";
const clearCmd = "logviewer.clearLogView";
const resetCmd = "logviewer.resetLogView";
const openCurrentFileCmd = "logviewer.openCurrentFile";

let _followTail = true;

function focusTail(editor: vscode.TextEditor) {
    const lastLineRange = editor.document.lineAt(editor.document.lineCount - 1).range;
    editor.revealRange(lastLineRange);
}

function getFollowTailText() {
    return _followTail ? "$(flame) Don't Follow Tail" : "$(pulse) Follow Tail";
}

let statusBarItemPriority = 0;
function createStatusBarItem() {
    const item = vscode.window.createStatusBarItem(undefined, statusBarItemPriority);
    statusBarItemPriority++;
    return item;
}

//icons in https://octicons.github.com/

export function register(logProvider: LogProvider, subs: vscode.Disposable[]) {

    //watchings

    const watchingInfoItem = createStatusBarItem();
    watchingInfoItem.command = openCurrentFileCmd;
    subs.push(watchingInfoItem);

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

    subs.push(
        vscode.commands.registerCommand(openCurrentFileCmd, async () => {
            const activeEditor = vscode.window.activeTextEditor;
            if (!activeEditor) { return; }
            const logUri = activeEditor.document.uri;
            if (logUri.scheme !== "log") { return; }
            const state = logProvider.get(logUri);
            if (state && state.lastFileName) {
                const doc = await vscode.workspace.openTextDocument(state.lastFileName);
                const _ = await vscode.window.showTextDocument(doc);
            }
        })
    );

    //follow tail

    const followTailItem = createStatusBarItem();
    subs.push(followTailItem);
    followTailItem.command = toggleFollowTailCmd;
    followTailItem.text = getFollowTailText();

    function setFollowTail(followTail: boolean) {
        if (followTail === _followTail) {
            return;
        }
        _followTail = followTail;
        followTailItem.text = getFollowTailText();
        if (_followTail && vscode.window.activeTextEditor) {
            focusTail(vscode.window.activeTextEditor);
        }
    }

    subs.push(
        vscode.commands.registerCommand(toggleFollowTailCmd, () => {
            setFollowTail(!_followTail);
        })
    );

    subs.push(vscode.window.onDidChangeTextEditorVisibleRanges(e => {
        if (e.textEditor !== vscode.window.activeTextEditor) {
            return;
        }
        if (e.visibleRanges.length) {
            const lastLine = e.visibleRanges[e.visibleRanges.length - 1].end.line;
            const lastDocLine = e.textEditor.document.lineCount - 1;
            if (lastLine < lastDocLine) {
                setFollowTail(false);
            } else {
                setFollowTail(true);
            }
        }
    }));

    //reset

    const resetItem = createStatusBarItem();
    subs.push(resetItem);
    resetItem.command = resetCmd;
    resetItem.text = "$(history) Reset";

    subs.push(
        vscode.commands.registerCommand(resetCmd, async () => {
            if (vscode.window.activeTextEditor) {
                const uri = vscode.window.activeTextEditor.document.uri;
                const state = logProvider.get(uri);
                if (state) {
                    state.offset = undefined;
                    logProvider.reload(uri);
                }
            }
        })
    );

    //clear

    const clearItem = createStatusBarItem();
    subs.push(clearItem);
    clearItem.command = clearCmd;
    clearItem.text = "$(x) Clear";

    subs.push(
        vscode.commands.registerCommand(clearCmd, async () => {
            if (vscode.window.activeTextEditor) {
                const uri = vscode.window.activeTextEditor.document.uri;
                const state = logProvider.get(uri);
                if (state && state.lastFileName) {
                    const stat = await fs.stat(state.lastFileName);
                    state.offset = stat.size;
                    logProvider.reload(uri);
                }
            }
        })
    );

    //common

    const statusBarItems: vscode.StatusBarItem[] = [followTailItem, clearItem, resetItem, watchingInfoItem];

    function checkShow(editor: vscode.TextEditor | undefined) {
        if (editor && editor.document.uri.scheme === "log") {
            for (const item of statusBarItems) {
                item.show();
            }
            if (_followTail) {
                focusTail(editor);
            }
            setWatchingInfo(editor.document.uri);
        } else {
            for (const item of statusBarItems) {
                item.hide();
            }
        }
    }

    checkShow(vscode.window.activeTextEditor);

    subs.push(
        vscode.window.onDidChangeActiveTextEditor(editor => {
            checkShow(editor);
        })
    );

    subs.push(
        logProvider.onDidChange(uri => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                return;
            }

            if (editor.document.uri.toString() === uri.toString()) {
                setWatchingInfo(uri);
                if (_followTail) {
                    focusTail(editor);
                }
            }
        })
    );
}
