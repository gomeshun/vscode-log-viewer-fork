import * as vscode from "vscode";

export type WatchEntry = string | {
    readonly title?: string;
    readonly pattern: string;
    readonly options?: Partial<WatchOptions>;
};

export interface WatchOptions {
    readonly fileCheckInterval: number;
    readonly fileListInterval: number;
    readonly ignorePattern: string;
}

interface ConfigTypeMap {
    "watch": WatchEntry[];
    "options": Partial<WatchOptions>;
}

export function get<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] | undefined {
    const conf = vscode.workspace.getConfiguration("logViewer");
    return conf.get<ConfigTypeMap[K]>(name);
}
