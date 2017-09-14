import * as vscode from "vscode";
import * as fs from "fs-extra";
import { StringDecoder } from "string_decoder";
import { IGlobWatcher, ChokidarGlobWatcherConstructable as GlobWatcher } from "./globWatcher";

const decoder = new StringDecoder("utf8");

const ChunkSize = 64 * 1024;

let TheBuffer: Buffer | undefined;

async function lastChunk(file: string, offset?: number) {
    if (!TheBuffer) {
        TheBuffer = new Buffer(2 * ChunkSize);
    }
    if (!offset || offset < 0) {
        offset = 0;
    }
    const fd = await fs.open(file, "r");
    try {
        const stat = await fs.stat(file);
        const partSize = stat.size - offset;
        if (partSize <= 0) {
            return "";
        }
        let res: fs.ReadResult;
        if (partSize > ChunkSize) {
            const lastChunkSize = partSize % ChunkSize;
            const readSize = ChunkSize + lastChunkSize;
            res = await fs.read(fd, TheBuffer, 0, readSize, stat.size - lastChunkSize);
        } else {
            res = await fs.read(fd, TheBuffer, 0, partSize, offset);
        }
        const buff = res.buffer.slice(0, res.bytesRead);
        const text = decoder.write(buff);
        return text;
    } finally {
        await fs.close(fd);
    }
}

interface WatchState {
    readonly watcher: IGlobWatcher;
    lastFileName?: string;
    offset?: number;
}

export class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {

    private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly _watchedUris: Map<string, WatchState> = new Map();

    public has(uri: vscode.Uri): boolean {
        return this._watchedUris.has(uri.toString());
    }

    public get(uri: vscode.Uri): WatchState | undefined {
        return this._watchedUris.get(uri.toString());
    }

    public reload(uri: vscode.Uri): void {
        this._onDidChange.fire(uri);
    }

    private async watchUri(uri: vscode.Uri): Promise<WatchState> {
        const uriStr = uri.toString();
        let state = this._watchedUris.get(uriStr);
        if (state) {
            return state;
        }
        let pattern;
        if (uri.fragment) {
            pattern = uri.fragment;
        } else {
            pattern = uri.fsPath;
        }
        state = {
            watcher: new GlobWatcher(pattern)
        };
        state.watcher.onChange(e => {
            this._onDidChange.fire(uri);
        });
        this._watchedUris.set(uriStr, state);
        await state.watcher.startWatch();
        return state;
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    public async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken): Promise<string> {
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

    public unWatch(uri: vscode.Uri): void {
        const uriStr = uri.toString();
        const state = this._watchedUris.get(uriStr);
        if (state) {
            state.watcher.dispose();
            this._watchedUris.delete(uriStr);
        }
    }

    public unWatchAll(): void {
        for (const state of this._watchedUris.values()) {
            state.watcher.dispose();
        }
        this._watchedUris.clear();
    }

    public dispose(): void {
        for (const state of this._watchedUris.values()) {
            state.watcher.dispose();
        }
        this._watchedUris.clear();
        this._onDidChange.dispose();
    }
}
