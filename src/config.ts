import * as vscode from "vscode";
import { WatchOptions } from "chokidar";

export type WatchConfig = string | {
    title?: string;
    pattern: string;
};

export interface ConfigTypeMap {
    "watch": WatchConfig[];
    "chokidarWatchOptions": WatchOptions;
}

export function get<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] | undefined {
    const conf = vscode.workspace.getConfiguration("logViewer");
    return conf.get<ConfigTypeMap[K]>(name);
}
