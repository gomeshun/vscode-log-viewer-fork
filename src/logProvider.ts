import * as vscode from "vscode";
import GlobWatcher, { globPromise } from "./globWatcher"

export default class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {

    private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly WatchedUris: Map<vscode.Uri, GlobWatcher> = new Map();

    private async watchUri(uri: vscode.Uri) {
        if (this.WatchedUris.has(uri)) {
            return;
        }
        const globWatcher = new GlobWatcher(uri.fsPath);
        globWatcher.onChange(e => {
            this._onDidChange.fire(uri);
        });
        this.WatchedUris.set(uri, globWatcher);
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
        const w = this.WatchedUris.get(uri);
        if (w) {
            w.dispose();
            this.WatchedUris.delete(uri);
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