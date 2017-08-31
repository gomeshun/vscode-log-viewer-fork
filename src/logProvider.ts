import * as vscode from "vscode";
import * as fs from "fs-extra";
import { StringDecoder } from "string_decoder";
import { GlobWatcher, globPromise } from "./globWatcher"

const decoder = new StringDecoder("utf8");

const ChunkSize = 128 * 1024;

async function lastChunk(file: string) {
    const fd = await fs.open(file, "r");
    try {
        const stat = await fs.stat(file);
        let buff: Buffer;
        if (stat.size > ChunkSize) {
            const lastChunkSize = stat.size % ChunkSize;
            buff = new Buffer(ChunkSize + lastChunkSize);
            const res = await fs.read(fd, buff, 0, buff.length, stat.size - buff.length);
        } else {
            buff = new Buffer(stat.size);
            const res = await fs.read(fd, buff, 0, buff.length, 0);
        }
        const text = decoder.write(buff);
        return text;
    } finally {
        await fs.close(fd);
    }
}

export class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {

    private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly WatchedUris: Map<string, GlobWatcher> = new Map();

    private async watchUri(uri: vscode.Uri) {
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
        await w.startTimer()
        return w;
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken) {
        const w = await this.watchUri(uri);
        const file = await w.LastFile();
        if (file) {
            return await lastChunk(file);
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