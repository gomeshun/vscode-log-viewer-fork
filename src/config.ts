import * as vscode from "vscode";

interface WatchDef {
    readonly title: string | undefined;
    readonly pattern: string;
    readonly workspaceName: string | undefined;
    readonly options: Partial<WatchOptions> | undefined;
}

export interface Watch extends WatchDef {
    readonly index: number;
}

type WatchConfig = string | WatchDef;

export interface WatchOptions {
    readonly fileCheckInterval: number;
    readonly fileListInterval: number;
    readonly ignorePattern: string;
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

interface ConfigTypeMap {
    "watch": WatchConfig[];
    "options": Partial<WatchOptions>;
    "useRipgrep": boolean;
    "ripgrepPath": string | null;
    "useForwardSlashAsPathSeparatorOnWindows": boolean;
}

export function getConfig<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] | undefined {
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
