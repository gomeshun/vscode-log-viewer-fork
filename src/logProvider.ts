import * as vscode from "vscode";
import * as fs from "fs-extra";
import { StringDecoder } from "string_decoder";
import { IGlobWatcher, SimpleGlobWatcherConstructable as GlobWatcher } from "./globWatcher";
import { fromLogUri } from "./logUri";
import { log } from "./vscodeUtil";

const decoder = new StringDecoder("utf8");

const ChunkSize = 64 * 1024;

let TheBuffer: Buffer | undefined;

async function lastChunk(file: string, offset?: number): Promise<string> {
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

    private async watchUri(_uri: vscode.Uri): Promise<WatchState> {
        const uriStr = _uri.toString();
        const foundState = this._watchedUris.get(uriStr);
        if (foundState) {
            return foundState;
        }
        // copy (TEMP to test something)
        const uri = _uri.with({});
        const w = fromLogUri(uri);
        const newState = {
            watcher: new GlobWatcher(w)
        };
        newState.watcher.onChange(e => {
            //check lastfile before triggering event
            //so that listeners don't read old filename from the state
            this.checkLastFileChanged(newState, e.filename);
            this._onDidChange.fire(uri);
        });
        this._watchedUris.set(uriStr, newState);
        await newState.watcher.startWatch();
        return newState;
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onDidChange.event;
    }

    private checkLastFileChanged(state: WatchState, file: string) {
        if (file !== state.lastFileName) {
            state.lastFileName = file;
            state.offset = undefined;
        }
    }

    public async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken): Promise<string> {
        const state = await this.watchUri(uri);
        const file = await state.watcher.LastFile();
        if (file) {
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
