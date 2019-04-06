import * as vscode from "vscode";

interface WatchConfigObj {
    readonly title: string | undefined;
    readonly pattern: string;
    readonly workspaceName: string | undefined;
    readonly groupName: string | undefined;
    readonly options: Partial<WatchOptions> | undefined;
}

export interface Watch extends WatchConfigObj {
    readonly index: number;
}

type WatchConfig = string | WatchConfigObj;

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
    "watch": WatchConfig[] | undefined;
    "options": Partial<WatchOptions> | undefined;
    "useRipgrep": boolean;
    "ripgrepPath": string | null | undefined;
    "windows": WindowsConfig;
    "showStatusBarItemOnChange": boolean;
}

interface WindowsConfig {
    "allowBackslashAsPathSeparator": boolean;
}

export function getConfig<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] {
    const conf = vscode.workspace.getConfiguration("logViewer");
    return conf.get<ConfigTypeMap[K]>(name);
}

export function getWatches(): Watch[] {
    const xs = getConfig("watch");
    if (!xs) {
        return [];
    } else {
        return xs.map((x, i) => {
            if (typeof x === "string") {
                return {
                    index: i,
                    pattern: x,
                    options: undefined,
                    title: undefined,
                    groupName: undefined,
                    workspaceName: undefined
                };
            } else {
                return {
                    index: i,
                    ...x
                };
            }
        });
    }
}

const defaulOptions: Readonly<WatchOptions> = Object.freeze({
    fileCheckInterval: 500,
    fileListInterval: 2000,
    ignorePattern: "(node_modules|.git)",
    encoding: "utf8",
});

export function getEffectiveWatchOptions(watchIndex: number): WatchOptions {
    // copy
    const resultOpts = Object.assign({}, defaulOptions);

    const watches = getWatches();
    const globalOpts = getConfig("options");

    if (globalOpts) {
        Object.assign(resultOpts, globalOpts);
    }

    const watchFromCfg = watches[watchIndex];
    if (watchFromCfg) {
        Object.assign(resultOpts, watchFromCfg.options);
    }

    return resultOpts;
}