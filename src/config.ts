import * as vscode from "vscode";

export type WatchEntry = string | {
    title?: string;
    pattern: string;
    options?: Partial<WatchOptions>;
};

export interface WatchOptions {
    fileCheckInterval: number;
    fileListInterval: number;
    ignorePattern: string;
}

export interface ConfigTypeMap {
    "watch": WatchEntry[];
    "options": Partial<WatchOptions>;
}

export function get<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] | undefined {
    const conf = vscode.workspace.getConfiguration("logViewer");
    return conf.get<ConfigTypeMap[K]>(name);
}
