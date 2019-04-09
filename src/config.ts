import * as vscode from "vscode";
import { logger } from "./vscodeUtil";

interface ConfigGroup {
    readonly groupName: string;
    readonly watches: ReadonlyArray<ConfigEntry>;
}

interface ConfigWatch {
    readonly title: string | undefined;
    readonly pattern: string;
    readonly workspaceName: string | undefined;
    readonly options: Partial<WatchOptions> | undefined;
}

type ConfigEntry = string | ConfigWatch | ConfigGroup;

export interface WatchGroup {
    kind: "group";
    readonly groupName: string;
    readonly watches: ReadonlyArray<WatchEntry>;
}

export interface Watch extends ConfigWatch {
    kind: "watch";
    readonly path: ReadonlyArray<number>;
}

export type WatchEntry = WatchGroup | Watch;

export interface WatchOptions {
    readonly fileCheckInterval: number;
    readonly fileListInterval: number;
    readonly ignorePattern: string;
    readonly encoding: string;
}

/*
to add to package.json when ready

"logViewer.useRipgrep": {
    "type": "boolean",
    "default": false,
    "description": "Use ripgrep if available"
},
"logViewer.ripgrepPath": {
    "type": "string",
    "default": null,
    "description": "Path to ripgrep binary (if null the one bundled with vscode will be used)"
}
*/

export interface ConfigTypeMap {
    "watch": ConfigEntry[] | undefined;
    "options": Partial<WatchOptions> | undefined;
    "useRipgrep": boolean;
    "ripgrepPath": string | null | undefined;
    "windows": WindowsConfig;
    "showStatusBarItemOnChange": boolean;
    "chunkSizeKb": number;
}

interface WindowsConfig {
    "allowBackslashAsPathSeparator": boolean;
}

export function getConfig<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] {
    const conf = vscode.workspace.getConfiguration("logViewer");
    return conf.get<ConfigTypeMap[K]>(name);
}

export function getWatches(): WatchEntry[] {
    const xs = getConfig("watch");
    if (!xs) {
        return [];
    } else {
        return xs.map((x, i) => toWatchEntry(x, [i]));
    }
}

function toWatchEntry(configEntry: ConfigEntry, path: ReadonlyArray<number>): WatchEntry {
    if (typeof configEntry === "string") {
        return {
            kind: "watch",
            path: path,
            options: undefined,
            pattern: configEntry,
            title: configEntry,
            workspaceName: undefined,
        };
    } else if ("groupName" in configEntry) {

        return {
            kind: "group",
            groupName: configEntry.groupName,
            watches: configEntry.watches.map((x, i) => toWatchEntry(x, path.concat(i))),
        };
    } else {
        return {
            kind: "watch",
            path: path,
            ...configEntry
        };
    }
}

const defaulOptions: Readonly<WatchOptions> = Object.freeze({
    fileCheckInterval: 500,
    fileListInterval: 2000,
    ignorePattern: "(node_modules|.git)",
    encoding: "utf8",
});

function getByPath(watchPath: ReadonlyArray<number>): Watch | undefined {
    const watches = getWatches();
    let watch = watches[watchPath[0]];
    for (const i in watchPath.slice(1)) {
        if (watch.kind === "group") {
            watch = watch.watches[i];
        } else {
            logger.error(`Invalid watchPath ${JSON.stringify(watchPath)}`);
            return;
        }
    }
    if (watch.kind === "watch") {
        return watch;
    } else {
        logger.error(`Invalid watchPath ${JSON.stringify(watchPath)}`);
    }
}

export function getEffectiveWatchOptions(watchPath: ReadonlyArray<number>): WatchOptions {
    // copy
    const resultOpts = Object.assign({}, defaulOptions);

    const globalOpts = getConfig("options");

    if (globalOpts) {
        Object.assign(resultOpts, globalOpts);
    }

    const watch = getByPath(watchPath);
    if (watch && watch.options) {
        Object.assign(resultOpts, watch.options);
    }

    return resultOpts;
}