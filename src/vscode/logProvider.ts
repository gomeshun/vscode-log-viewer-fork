import * as vscode from "vscode";
import * as fs from "fs";
import { DecoderStream, getDecoder as getIconvDecoder } from "iconv-lite";
import { IGlobWatcher, SimpleGlobWatcherConstructable as GlobWatcher } from "./globWatcher";
import { fromLogUri, toLogUri } from "./logUri";
import { ConfigService } from "./config";
import { getInstace } from "../common/container";
import { Logger } from "../common/logger";
import { WatchEntry } from "../common/config";
import { assertNever } from "../common/util";

let TheBuffer: Buffer | undefined;

function getChunkSize(configSvc: ConfigService) {
    let chunkSize = configSvc.get("chunkSizeKb");
    if (!chunkSize || chunkSize <= 0) {
        chunkSize = 64;
    }
    return chunkSize * 1024;
}

async function lastChunk(
    file: string,
    decoder: DecoderStream,
    offset: number | undefined,
    configSvc: ConfigService,
): Promise<string> {
    const chunkSize = getChunkSize(configSvc);
    if (
        !TheBuffer ||
        // buffer created for a different chunkSize
        TheBuffer.length !== 2 * chunkSize
    ) {
        TheBuffer = Buffer.alloc(2 * chunkSize);
    }

    if (!offset || offset < 0) {
        offset = 0;
    }
    const fd = await fs.promises.open(file, "r");
    try {
        const stat = await fd.stat();
        const partSize = stat.size - offset;
        if (partSize <= 0) {
            return "";
        }
        let res;
        if (partSize > chunkSize) {
            const lastChunkSize = partSize % chunkSize;
            const readSize = chunkSize + lastChunkSize;
            res = await fd.read(TheBuffer, 0, readSize, stat.size - readSize);
        } else {
            res = await fd.read(TheBuffer, 0, partSize, offset);
        }
        const buff = res.buffer.slice(0, res.bytesRead);
        const text = decoder.write(buff);
        return text;
    } finally {
        await fd.close();
    }
}

const _decoders: { [encoding: string]: DecoderStream | undefined } = {};
function getDecoder(encoding: string): DecoderStream {
    let decoder = _decoders[encoding];
    if (decoder) {
        // clear internal buffer
        decoder.end();
        return decoder;
    }
    try {
        decoder = getIconvDecoder(encoding);
        _decoders[encoding] = decoder;
        return decoder;
    } catch (error) {
        getInstace("logger").error(error);
        return getDecoder("utf8");
    }
}

interface WatchStateInternal {
    readonly watcher: IGlobWatcher;
    readonly decoder: DecoderStream;
    lastFileName: string | undefined;
    offset: number | undefined;
    text: string | undefined;
    lastChangedOn: Date;
}

export interface WatchState {
    readonly uri: vscode.Uri;
    readonly lastFileName: string | undefined;
    readonly text: string | undefined;
    readonly lastChangedOn: Date;
}

export class LogProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {
    private readonly _onContentProviderDidChange = new vscode.EventEmitter<vscode.Uri>();
    private readonly _onChange = new vscode.EventEmitter<WatchState>();
    private readonly _subs: vscode.Disposable[] = [this._onContentProviderDidChange, this._onChange];
    private readonly _watchedUris: Map<string, WatchStateInternal> = new Map<string, WatchStateInternal>();

    constructor(private readonly configSvc: ConfigService, private readonly logger: Logger) {
        this._subs.push(
            configSvc.onChange(() => {
                this.checkForOrphanWatches();
            }),
        );
    }

    public has(uri: vscode.Uri): boolean {
        return this._watchedUris.has(uri.toString());
    }

    public get(uri: vscode.Uri): WatchState | undefined {
        const uriStr = uri.toString();
        const state = this._watchedUris.get(uriStr);
        if (!state) {
            return;
        }
        return {
            uri: uri,
            lastChangedOn: state.lastChangedOn,
            lastFileName: state.lastFileName,
            text: state.text,
        };
    }

    public async clearContents(uri: vscode.Uri): Promise<void> {
        const state = this._watchedUris.get(uri.toString());
        if (state?.lastFileName) {
            const stat = await fs.promises.stat(state.lastFileName);
            state.offset = stat.size;
            await this.checkChange(uri, state, state.lastFileName);
        }
    }

    public async restoreContents(uri: vscode.Uri): Promise<void> {
        const state = this._watchedUris.get(uri.toString());
        if (state?.lastFileName) {
            state.offset = undefined;
            await this.checkChange(uri, state, state.lastFileName);
        }
    }

    public reload(uri: vscode.Uri): void {
        this._onContentProviderDidChange.fire(uri);
    }

    private async watchUri(uri: vscode.Uri): Promise<WatchStateInternal> {
        const uriStr = uri.toString();
        const foundState = this._watchedUris.get(uriStr);
        if (foundState) {
            return foundState;
        }
        const w = fromLogUri(uri);
        const options = this.configSvc.getEffectiveWatchOptions(w.id);
        const newState: WatchStateInternal = {
            watcher: new GlobWatcher(options, w),
            decoder: getDecoder(options.encoding),
            lastChangedOn: new Date(),
            lastFileName: undefined,
            offset: undefined,
            text: undefined,
        };
        newState.watcher.onChange(e => {
            void this.checkChange(uri, newState, e.filename);
        });
        this._watchedUris.set(uriStr, newState);

        this.logger.info(`Starting watch: "${w.title ?? w.pattern}"`);
        await newState.watcher.startWatch();
        // without this provideTextDocumentContent doesn't get text the first time
        await this.checkChange(uri, newState, newState.watcher.LastFile());

        return newState;
    }

    private async checkChange(
        uri: vscode.Uri,
        _state: WatchStateInternal,
        filename: string | undefined,
    ): Promise<void> {
        // otherwise assigning to state below triggers require-atomic-updates eslint rule
        const state = _state;

        // check if filename changed
        let didChange = false;
        if (state.lastFileName !== filename) {
            state.lastFileName = filename;
            state.offset = undefined;
            didChange = true;
        }

        // check if content changed
        let text: string | undefined;
        if (filename) {
            text = await lastChunk(filename, state.decoder, state.offset, this.configSvc);
        } else {
            text = undefined;
        }

        if (state.text !== text) {
            state.text = text;
            state.lastChangedOn = new Date();
            didChange = true;
        }

        // should this also fire only if content changed?
        this._onContentProviderDidChange.fire(uri);

        if (didChange) {
            this.logger.debug(() => {
                const w = fromLogUri(uri);
                let msg = `Change for "${w.title ?? w.pattern}"`;
                if (filename) {
                    msg += ` on ${filename}`;
                }
                return msg;
            });
            this._onChange.fire({
                uri: uri,
                lastChangedOn: state.lastChangedOn,
                lastFileName: state.lastFileName,
                text: state.text,
            });
        }
    }

    get onDidChange(): vscode.Event<vscode.Uri> {
        return this._onContentProviderDidChange.event;
    }

    get onChange(): vscode.Event<WatchState> {
        return this._onChange.event;
    }

    public async provideTextDocumentContent(
        uri: vscode.Uri,
        _token: vscode.CancellationToken,
    ): Promise<string> {
        const state = await this.watchUri(uri);
        if (typeof state.text !== "undefined") {
            return state.text || "\n"; // with empty string vscode keeps the previous text
        } else {
            return "no matching file found";
        }
    }

    private logUnwatch(uri: vscode.Uri | string) {
        this.logger.info(() => {
            if (typeof uri === "string") {
                uri = vscode.Uri.parse(uri);
            }
            const w = fromLogUri(uri);
            return `Stopping watch: "${w.title ?? w.pattern}"`;
        });
    }

    public unWatch(uri: vscode.Uri): void {
        const uriStr = uri.toString();
        const state = this._watchedUris.get(uriStr);
        if (state) {
            this.logUnwatch(uri);
            state.watcher.dispose();
            this._watchedUris.delete(uriStr);
        }
    }

    public unWatchAll(): void {
        for (const [uriStr, state] of this._watchedUris.entries()) {
            this.logUnwatch(uriStr);
            state.watcher.dispose();
        }
        this._watchedUris.clear();
    }

    private checkForOrphanWatches() {
        // remove watches whose config has been changed or removed
        const newWatchUriStrs = new Set<string>();
        function collectWatches(ws: readonly WatchEntry[]) {
            for (const w of ws) {
                switch (w.kind) {
                    case "watch": {
                        const uri = toLogUri(w);
                        newWatchUriStrs.add(uri.toString());
                        break;
                    }
                    case "group": {
                        collectWatches(w.watches);
                        break;
                    }
                    default:
                        assertNever(w);
                }
            }
        }
        collectWatches(this.configSvc.getWatches());

        for (const [uriStr, state] of this._watchedUris.entries()) {
            if (!newWatchUriStrs.has(uriStr)) {
                this.logUnwatch(uriStr);
                state.watcher.dispose();
                this._watchedUris.delete(uriStr);
            }
        }
    }

    public dispose(): void {
        this.unWatchAll();
        for (const sub of this._subs) {
            sub.dispose();
        }
    }
}

export function registerLogProvider(
    subs: vscode.Disposable[],
    configSvc: ConfigService,
    logger: Logger,
): LogProvider {
    const logProvider = new LogProvider(configSvc, logger);

    subs.push(logProvider);
    subs.push(vscode.workspace.registerTextDocumentContentProvider("log", logProvider));

    subs.push(
        vscode.workspace.onDidCloseTextDocument(doc => {
            if (doc.uri.scheme === "log") {
                logProvider.unWatch(doc.uri);
            }
        }),
    );

    return logProvider;
}
