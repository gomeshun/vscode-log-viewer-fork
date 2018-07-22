import * as vscode from "vscode";
import { isTest, ensureTest } from "./util";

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
    "watch": WatchConfig[] | undefined;
    "options": Partial<WatchOptions> | undefined;
    "useRipgrep": boolean;
    "ripgrepPath": string | null | undefined;
    "windows": WindowsConfig;
}

interface WindowsConfig {
    "allowBackslashAsPathSeparator": boolean;
}

export function getConfig<K extends keyof ConfigTypeMap>(name: K): ConfigTypeMap[K] {
    if (isTest()) {
        const testConfVal = _testConfig[name];
        if (typeof testConfVal !== "undefined") {
            return testConfVal;
        }
    }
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

const _testConfig: Partial<ConfigTypeMap> = {};
export function testSetConfiguration(config: Partial<ConfigTypeMap>): void {
    ensureTest();
    Object.assign(_testConfig, config);
}