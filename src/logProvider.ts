import * as vscode from "vscode";
import * as fs from "fs-extra";
import { StringDecoder } from "string_decoder";
import { GlobWatcher, globPromise } from "./globWatcher"

const decoder = new StringDecoder("utf8");

const ChunkSize = 128 * 1024;

async function lastChunk(file: string, offset?: number) {
    if (!offset || offset < 0) {
        offset = 0;
    }
    const fd = await fs.open(file, "r");
    try {
        const stat = await fs.stat(file);
        let partSize = stat.size - offset;
        if (partSize <= 0) {
            return "";
        }
        let buff: Buffer;
        if (partSize > ChunkSize) {
            const lastChunkSize = partSize % ChunkSize;
            buff = new Buffer(ChunkSize + lastChunkSize);
            const res = await fs.read(fd, buff, 0, buff.length, stat.size - lastChunkSize);
        } else {
            buff = new Buffer(partSize);
            const res = await fs.read(fd, buff, 0, buff.length, offset);
        }
        const text = decoder.write(buff);
        return text;
    } finally {
        await fs.close(fd);
    }
}

interface WatchState {
    readonly watcher: GlobWatcher
    lastFileName?: string
    offset?: number
}

export class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {

    private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly _watchedUris: Map<string, WatchState> = new Map();

    public get watchedUris(): ReadonlyMap<string, WatchState> {
        return this._watchedUris;
    }


    private async watchUri(uri: vscode.Uri) {
        const uriStr = uri.toString();
        let state = this._watchedUris.get(uriStr);
        if (state) {
            return state;
        }
        state = {
            watcher: new GlobWatcher(uri.fsPath)
        };
        state.watcher.onChange(e => {
            this._onDidChange.fire(uri);
        });
        this._watchedUris.set(uriStr, state);
        await state.watcher.startTimers()
        return state;
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken) {
        const state = await this.watchUri(uri);
        const file = await state.watcher.LastFile();
        if (file) {
            if (file !== state.lastFileName) {
                state.lastFileName = file;
                state.offset = undefined;
            }
            return await lastChunk(file, state.offset);
        } else {
            return "no matching file found";
        }
    }

    unWatch(uri: vscode.Uri) {
        const uriStr = uri.toString();
        const state = this._watchedUris.get(uriStr);
        if (state) {
            state.watcher.dispose();
            this._watchedUris.delete(uriStr);
            this._onDidChange.fire(uri);
        }
    }

    dispose() {
        for (const state of this._watchedUris.values()) {
            state.watcher.dispose();
        }
        this._watchedUris.clear();
        this._onDidChange.dispose();
    }
}