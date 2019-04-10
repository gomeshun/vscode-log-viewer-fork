import { IConfigService } from "./config";
import * as vscode from "vscode";
import { logger } from "./vscodeUtil";

interface Container {
    config: IConfigService;
}

const container: Map<string, unknown> = new Map();

export function registerService<K extends keyof Container>(k: K, instance: Container[K]) {
    container.set(k, instance);
}

export function getInstace<K extends keyof Container>(k: K): Container[K] {
    const instance = container.get(k);
    if (instance == null) {
        throw new Error(`Missing registration for "${k}"`);
    }
    return instance as Container[K];
}

function isDisposable(x: unknown): x is vscode.Disposable {
    if (typeof x !== "object" || x == null) {
        return false;
    }
    if ("dispose" in x && typeof (x as any).dispose === "function") {
        return true;
    }
    return false;
}

export function disposeContainer() {
    try {
        for (const x of container.values()) {
            if (isDisposable(x)) {
                try {
                    x.dispose();
                } catch (e) {
                    logger.error(e);
                }
            }
        }
    } finally {
        container.clear();
    }
}