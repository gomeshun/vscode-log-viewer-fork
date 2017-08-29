import * as vscode from "vscode";
import { LogProvider } from "./logProvider";

const toggleFollowTailCmd = "toggleFollowTail";

let followTail = false;

function focusTail(editor: vscode.TextEditor) {
    const lastLineRange = editor.document.lineAt(editor.document.lineCount - 1).range;
    editor.revealRange(lastLineRange);
}

function getText() {
    return followTail ? "Don't Follow Tail" : "Follow Tail";
}


export function register(logProvider: LogProvider, subs: vscode.Disposable[]) {

    function checkShow(editor: vscode.TextEditor | undefined) {
        if (editor && editor.document.uri.scheme === "log") {
            statusBarItem.show();
        } else {
            statusBarItem.hide();
        }
    }

    const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right)
    subs.push(statusBarItem);
    statusBarItem.command = toggleFollowTailCmd;
    statusBarItem.text = getText();
    checkShow(vscode.window.activeTextEditor);

    subs.push(
        vscode.commands.registerCommand(toggleFollowTailCmd, () => {
            followTail = !followTail;
            statusBarItem.text = getText();
            if (followTail && vscode.window.activeTextEditor) {
                focusTail(vscode.window.activeTextEditor);
            }
        })
    );

    subs.push(
        logProvider.onDidChange(uri => {
            if (!followTail) return;
            const editor = vscode.window.activeTextEditor;
            if (editor && editor.document.uri.toString() === uri.toString()) {
                focusTail(editor);
            }
        })
    );

    subs.push(
        vscode.window.onDidChangeActiveTextEditor(editor => {
            checkShow(editor);
        })
    );
}