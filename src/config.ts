import * as vscode from "vscode";

export type WatchConfig = string | {
    title?: string;
    pattern: string;
};

export interface ConfigTypeMap {
    "watch": WatchConfig[];
}

export function get<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] | undefined {
    const conf = vscode.workspace.getConfiguration("logViewer");
    return conf.get<ConfigTypeMap[K]>(name);
}
