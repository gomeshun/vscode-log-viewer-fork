import * as vscode from "vscode";
import * as fs from "fs-extra";
import GlobWatcher, { globPromise } from "./globWatcher"

export default class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {

    private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly WatchedUris: Map<string, GlobWatcher> = new Map();

    private watchUri(uri: vscode.Uri) {
        const uriStr = uri.toString();
        let w = this.WatchedUris.get(uriStr);
        if (w) {
            return w;
        }
        w = new GlobWatcher(uri.fsPath);
        w.onChange(e => {
            this._onDidChange.fire(uri);
        });
        this.WatchedUris.set(uriStr, w);
        return w;
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken) {
        const w = this.watchUri(uri);
        const file = await w.LastFile();
        if (file) {
            //HACK
            const text = await fs.readFile(file, "utf8");
            const lines = text.split(/\r?\n/);
            if (lines.length < 1000) {
                return text;
            } else {
                return lines.slice(lines.length - 1000, lines.length).join("\n");
            }
        } else {
            return "no matching file found";
        }
    }

    unWatch(uri: vscode.Uri) {
        const uriStr = uri.toString();
        const w = this.WatchedUris.get(uriStr);
        if (w) {
            w.dispose();
            this.WatchedUris.delete(uriStr);
            this._onDidChange.fire(uri);
        }
    }

    dispose() {
        for (const w of this.WatchedUris.values()) {
            w.dispose();
        }
        this.WatchedUris.clear();
        this._onDidChange.dispose();
    }
}