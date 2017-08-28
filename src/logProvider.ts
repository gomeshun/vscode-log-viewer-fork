import * as vscode from "vscode";
import GlobWatcher, { globPromise } from "./globWatcher"

export default class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {

    private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly WatchedUris: Map<string, GlobWatcher> = new Map();

    private async watchUri(uri: vscode.Uri) {
        const uriStr = uri.toString();
        if (this.WatchedUris.has(uriStr)) {
            return;
        }
        const globWatcher = new GlobWatcher(uri.fsPath);
        globWatcher.onChange(e => {
            this._onDidChange.fire(uri);
        });
        this.WatchedUris.set(uriStr, globWatcher);
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken) {
        this.watchUri(uri);
        const files = await globPromise(uri.fsPath);
        return new Date().toISOString() + "\n" + files.join("\n");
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