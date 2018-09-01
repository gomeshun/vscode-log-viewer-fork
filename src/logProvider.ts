import * as vscode from "vscode";
import * as fs from "fs-extra";
import { IGlobWatcher, SimpleGlobWatcherConstructable as GlobWatcher } from "./globWatcher";
import { fromLogUri } from "./logUri";
import { getEffectiveWatchOptions } from "./config";
import { NodeStringDecoder, StringDecoder } from "string_decoder";
import { logger } from "./vscodeUtil";

const ChunkSize = 64 * 1024;

let TheBuffer: Buffer | undefined;

async function lastChunk(file: string, decoder: NodeStringDecoder, offset?: number): Promise<string> {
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

const _decoders: { [encoding: string]: NodeStringDecoder | undefined } = {};
function getDecoder(encoding: string): NodeStringDecoder {
    let decoder = _decoders[encoding];
    if (decoder) {
        // clear internal buffer
        decoder.end();
        return decoder;
    }
    try {
        decoder = new StringDecoder(encoding);
        _decoders[encoding] = decoder;
        return decoder;
    } catch (error) {
        logger.error(error);
        return getDecoder("utf8");
    }
}

interface WatchState {
    readonly watcher: IGlobWatcher;
    readonly decoder: NodeStringDecoder;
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
        const foundState = this._watchedUris.get(uriStr);
        if (foundState) {
            return foundState;
        }
        const w = fromLogUri(uri);
        const options = getEffectiveWatchOptions(w.index);
        const newState: WatchState = {
            watcher: new GlobWatcher(options, w),
            decoder: getDecoder(options.encoding),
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

    private checkLastFileChanged(state: WatchState, file: string | undefined) {
        if (file !== state.lastFileName) {
            state.lastFileName = file;
            state.offset = undefined;
        }
    }

    public async provideTextDocumentContent(uri: vscode.Uri, token: vscode.CancellationToken): Promise<string> {
        const state = await this.watchUri(uri);
        const file = await state.watcher.LastFile();
        if (file) {
            return await lastChunk(file, state.decoder, state.offset);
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
        this.unWatchAll();
        this._onDidChange.dispose();
    }
}
