import * as vscode from "vscode";
import * as fs from "fs-extra";
import { LogProvider } from "./logProvider";
import { log } from "./util";
import * as path from "path";

const toggleFollowTailCmd = "toggleFollowTail";
const clearCmd = "clearLogView";
const resetCmd = "resetLogView";

let followTail = false;

function focusTail(editor: vscode.TextEditor) {
    const lastLineRange = editor.document.lineAt(editor.document.lineCount - 1).range;
    editor.revealRange(lastLineRange);
}

function getFollowTailText() {
    return followTail ? "Don't Follow Tail" : "Follow Tail";
}

export function register(logProvider: LogProvider, subs: vscode.Disposable[]) {

    //follow tail

    const followTailItem = vscode.window.createStatusBarItem(undefined, 0);
    subs.push(followTailItem);
    followTailItem.command = toggleFollowTailCmd;
    followTailItem.text = getFollowTailText();

    subs.push(
        vscode.commands.registerCommand(toggleFollowTailCmd, () => {
            followTail = !followTail;
            followTailItem.text = getFollowTailText();
            if (followTail && vscode.window.activeTextEditor) {
                focusTail(vscode.window.activeTextEditor);
            }
        })
    );

    //clear

    const clearItem = vscode.window.createStatusBarItem(undefined, 2);
    subs.push(clearItem);
    clearItem.command = clearCmd;
    clearItem.text = "Clear";

    subs.push(
        vscode.commands.registerCommand(clearCmd, async () => {
            if (vscode.window.activeTextEditor) {
                const uri = vscode.window.activeTextEditor.document.uri;
                const state = logProvider.watchedUris.get(uri.toString());
                if (state && state.lastFileName) {
                    const stat = await fs.stat(state.lastFileName);
                    state.offset = stat.size;
                    logProvider.reload(uri);
                }
            }
        })
    );

    //reset

    const resetItem = vscode.window.createStatusBarItem(undefined, 1);
    subs.push(resetItem);
    resetItem.command = resetCmd;
    resetItem.text = "Reset";

    subs.push(
        vscode.commands.registerCommand(resetCmd, async () => {
            if (vscode.window.activeTextEditor) {
                const uri = vscode.window.activeTextEditor.document.uri;
                const state = logProvider.watchedUris.get(uri.toString());
                if (state) {
                    state.offset = undefined;
                    logProvider.reload(uri);
                }
            }
        })
    );

    //watches

    const watchingInfoItem = vscode.window.createStatusBarItem();
    subs.push(watchingInfoItem);

    function setWatchingInfo(curUriStr: string) {
        const state = logProvider.watchedUris.get(curUriStr);
        if (state && state.lastFileName) {
            watchingInfoItem.text = path.basename(state.lastFileName);
            watchingInfoItem.tooltip = state.lastFileName;
        } else {
            watchingInfoItem.text = "";
            watchingInfoItem.tooltip = "";
        }
    }

    //watchesItem.command = watchesCmd;

    // subs.push(
    //     vscode.commands.registerCommand(watchesCmd, async (...args) => {
    //         const uris = [...logProvider.watchedUris.keys()];
    //         const sel = await vscode.window.showQuickPick(uris);
    //         if (sel) {
    //             const state = logProvider.watchedUris.get(sel);
    //             if (state) {
    //                 const uri = vscode.Uri.parse(sel);
    //                 logProvider.unWatch(uri);
    //             }
    //         }
    //     })
    // );

    //common

    const statusBarItems: vscode.StatusBarItem[] = [followTailItem, clearItem, resetItem, watchingInfoItem];

    function checkShow(editor: vscode.TextEditor | undefined) {
        if (editor && editor.document.uri.scheme === "log") {
            for (const item of statusBarItems) {
                item.show();
            }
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
            setWatchingInfo(editor.document.uri.toString());
        })
    );

    subs.push(
        logProvider.onDidChange(uri => {
            const editor = vscode.window.activeTextEditor;
            if (!editor) {
                return;
            }
            const curUriStr = editor.document.uri.toString();

            if (followTail) {
                if (curUriStr === uri.toString()) {
                    focusTail(editor);
                }
            }

            setWatchingInfo(curUriStr);
        })
    );
}
