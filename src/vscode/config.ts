import * as os from "node:os";
import * as path from "node:path";
import * as process from "node:process";
import * as vscode from "vscode";
import {
    DefaulOptions,
    resolveVariables,
    VariableResolveContext,
    type ConfigTypeMap,
    type IConfigService,
    type Watch,
    type WatchEntry,
    type WatchOptions,
} from "../common/config";

interface ConfigGroup {
    readonly groupName: string;
    readonly watches: ReadonlyArray<ConfigEntry>;
}

type ConfigGroupPath = readonly string[];

interface ConfigWatch {
    readonly title: string | undefined;
    readonly pattern: string | string[];
    readonly workspaceName: string | undefined;
    readonly options: Partial<WatchOptions> | undefined;
}

type ConfigEntry = string | ConfigWatch | ConfigGroup;

interface InternalConfigTypeMap extends ConfigTypeMap {
    watch: ConfigEntry[] | undefined;
}

const configurationSection = "logViewer";

function normalizeConfigPath(value: string): string {
    return value.replace(/\\/g, "/");
}

function normalizeExtension(value: string): string {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
        return "";
    }
    return trimmed.startsWith(".") ? trimmed : `.${trimmed}`;
}

export class ConfigService implements vscode.Disposable, IConfigService {
    private readonly _onChange = new vscode.EventEmitter<void>();
    private config!: vscode.WorkspaceConfiguration & InternalConfigTypeMap;
    private readonly watches: WatchEntry[] = [];
    private readonly watchesById = new Map<number, Watch>();
    private seqId = 0;

    constructor() {
        this.load();
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration(configurationSection)) {
                this.load();
                this._onChange.fire();
            }
        });
    }

    private nextId() {
        return this.seqId++;
    }

    private readonly toWatchEntry = (configEntry: ConfigEntry, ctx: VariableResolveContext): WatchEntry => {
        if (typeof configEntry === "string") {
            const watch: Watch = {
                kind: "watch",
                id: this.nextId(),
                options: undefined,
                pattern: resolveVariables(configEntry, ctx),
                title: configEntry,
                workspaceName: undefined,
            };
            this.watchesById.set(watch.id, watch);
            return watch;
        } else if ("groupName" in configEntry) {
            return {
                kind: "group",
                groupName: configEntry.groupName,
                watches: configEntry.watches.map(x => this.toWatchEntry(x, ctx)),
            };
        } else {
            const watch: Watch = {
                kind: "watch",
                id: this.nextId(),
                ...configEntry,
                pattern: Array.isArray(configEntry.pattern)
                    ? configEntry.pattern.map(x => resolveVariables(x, ctx))
                    : resolveVariables(configEntry.pattern, ctx),
            };
            this.watchesById.set(watch.id, watch);
            return watch;
        }
    };

    get onChange(): vscode.Event<void> {
        return this._onChange.event;
    }

    private load() {
        this.watches.splice(0);
        this.watchesById.clear();
        this.seqId = 0;
        this.config = vscode.workspace.getConfiguration(configurationSection) as ConfigService["config"];
        const configWatches = this.config.watch;
        if (configWatches) {
            const ctx: VariableResolveContext = {
                env: process.env,
                home: os.homedir(),
                workspaceFolder: vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
                allowBackslashAsPathSeparator: this.config.windows.allowBackslashAsPathSeparator,
            };
            for (const w of configWatches) {
                this.watches.push(this.toWatchEntry(w, ctx));
            }
        }
    }

    public get<K extends keyof ConfigTypeMap>(key: K): ConfigTypeMap[K] | undefined {
        return this.config.get(key);
    }

    public getAllowedAddFileExtensions(): string[] {
        const configured = this.config.get<string[]>("addFileExtensions") ?? [".log"];
        return configured.map(normalizeExtension).filter((value): value is string => value.length > 0);
    }

    public getWatches(): WatchEntry[] {
        return this.watches;
    }

    public async addFileWatch(fileUri: vscode.Uri, targetGroupPath?: ConfigGroupPath): Promise<"added" | "exists"> {
        const watch = this.createWatchFromFile(fileUri);
        const watchPattern = Array.isArray(watch.pattern) ? watch.pattern[0] : watch.pattern;
        const configEntries = Array.isArray(this.config.watch) ? [...this.config.watch] : [];

        if (configEntries.some(entry => this.hasMatchingPattern(entry, watchPattern, watch.workspaceName))) {
            return "exists";
        }

        const groupPath = targetGroupPath ?? this.getDefaultGroupPath(watchPattern);
        const nextEntries = this.insertWatch(configEntries, watch, groupPath);
        await vscode.workspace
            .getConfiguration(configurationSection)
            .update("watch", nextEntries, vscode.ConfigurationTarget.Workspace);
        return "added";
    }

    public async renameWatchTitle(
        pattern: string | string[],
        workspaceName: string | undefined,
        title: string | undefined,
    ): Promise<boolean> {
        const configEntries = Array.isArray(this.config.watch) ? [...this.config.watch] : [];
        const [nextEntries, updated] = this.renameTitleInEntries(configEntries, pattern, workspaceName, title);
        if (!updated) {
            return false;
        }

        await vscode.workspace
            .getConfiguration(configurationSection)
            .update("watch", nextEntries, vscode.ConfigurationTarget.Workspace);
        return true;
    }

    public async renameGroup(groupPath: readonly string[], nextName: string): Promise<boolean> {
        if (groupPath.length === 0) {
            return false;
        }

        const configEntries = Array.isArray(this.config.watch) ? [...this.config.watch] : [];
        const [nextEntries, updated] = this.renameGroupInEntries(configEntries, groupPath, nextName);
        if (!updated) {
            return false;
        }

        await vscode.workspace
            .getConfiguration(configurationSection)
            .update("watch", nextEntries, vscode.ConfigurationTarget.Workspace);
        return true;
    }

    public async removeWatch(pattern: string | string[], workspaceName: string | undefined): Promise<boolean> {
        const configEntries = Array.isArray(this.config.watch) ? [...this.config.watch] : [];
        const [nextEntries, removed] = this.removeWatchFromEntries(configEntries, pattern, workspaceName);
        if (!removed) {
            return false;
        }

        await vscode.workspace
            .getConfiguration(configurationSection)
            .update("watch", nextEntries, vscode.ConfigurationTarget.Workspace);
        return true;
    }

    public async removeGroup(groupPath: readonly string[]): Promise<boolean> {
        if (groupPath.length === 0) {
            return false;
        }

        const configEntries = Array.isArray(this.config.watch) ? [...this.config.watch] : [];
        const [nextEntries, removed] = this.removeGroupFromEntries(configEntries, groupPath);
        if (!removed) {
            return false;
        }

        await vscode.workspace
            .getConfiguration(configurationSection)
            .update("watch", nextEntries, vscode.ConfigurationTarget.Workspace);
        return true;
    }

    public getEffectiveWatchOptions(watchId: number): WatchOptions {
        // copy
        const resultOpts = Object.assign({}, DefaulOptions);

        const globalOpts = this.config.options;

        if (globalOpts != null) {
            Object.assign(resultOpts, globalOpts);
        }

        const watch = this.watchesById.get(watchId);
        if (watch?.options) {
            Object.assign(resultOpts, watch.options);
        }

        return resultOpts;
    }

    public dispose(): void {
        this._onChange.dispose();
    }

    private createWatchFromFile(fileUri: vscode.Uri): ConfigWatch {
        const workspaceFolder = vscode.workspace.getWorkspaceFolder(fileUri);
        const workspaceFolders = vscode.workspace.workspaceFolders;
        const multipleWorkspaceFolders = workspaceFolders != null && workspaceFolders.length > 1;

        let pattern = fileUri.fsPath;
        let workspaceName: string | undefined;
        if (workspaceFolder != null) {
            pattern = path.relative(workspaceFolder.uri.fsPath, fileUri.fsPath);
            if (multipleWorkspaceFolders) {
                workspaceName = workspaceFolder.name;
            }
        }

        return {
            title: path.basename(fileUri.fsPath),
            pattern: normalizeConfigPath(pattern),
            workspaceName,
            options: undefined,
        };
    }

    private getDefaultGroupPath(pattern: string): ConfigGroupPath | undefined {
        const dirName = path.posix.dirname(pattern);
        return dirName === "." ? undefined : [dirName];
    }

    private hasMatchingPattern(
        entry: ConfigEntry,
        pattern: string,
        workspaceName: string | undefined,
    ): boolean {
        if (typeof entry === "string") {
            return workspaceName == null && normalizeConfigPath(entry) === pattern;
        }
        if ("groupName" in entry) {
            return entry.watches.some(child => this.hasMatchingPattern(child, pattern, workspaceName));
        }

        if (entry.workspaceName !== workspaceName) {
            return false;
        }
        if (Array.isArray(entry.pattern)) {
            return entry.pattern.some(value => normalizeConfigPath(value) === pattern);
        }
        return normalizeConfigPath(entry.pattern) === pattern;
    }

    private insertWatch(configEntries: ConfigEntry[], watch: ConfigWatch, groupPath: ConfigGroupPath | undefined): ConfigEntry[] {
        if (groupPath == null || groupPath.length === 0) {
            configEntries.push(watch);
            return configEntries;
        }

        return this.insertWatchAtGroupPath(configEntries, watch, groupPath);
    }

    private insertWatchAtGroupPath(
        configEntries: ConfigEntry[],
        watch: ConfigWatch,
        groupPath: ConfigGroupPath,
    ): ConfigEntry[] {
        const [head, ...tail] = groupPath;
        let updated = false;
        const nextEntries = configEntries.map(entry => {
            if (typeof entry !== "string" && "groupName" in entry && entry.groupName === head) {
                updated = true;
                if (tail.length === 0) {
                    return {
                        ...entry,
                        watches: [...entry.watches, watch],
                    };
                }
                return {
                    ...entry,
                    watches: this.insertWatchAtGroupPath([...entry.watches], watch, tail),
                };
            }
            return entry;
        });

        if (updated) {
            return nextEntries;
        }

        if (tail.length === 0) {
            return [
                ...nextEntries,
                {
                    groupName: head,
                    watches: [watch],
                },
            ];
        }

        return [
            ...nextEntries,
            {
                groupName: head,
                watches: this.insertWatchAtGroupPath([], watch, tail),
            },
        ];
    }

    private renameTitleInEntries(
        configEntries: ConfigEntry[],
        pattern: string | string[],
        workspaceName: string | undefined,
        title: string | undefined,
    ): [ConfigEntry[], boolean] {
        let updated = false;
        const nextEntries = configEntries.map(entry => {
            if (typeof entry === "string") {
                return entry;
            }
            if ("groupName" in entry) {
                const [nextWatches, groupUpdated] = this.renameTitleInEntries(
                    [...entry.watches],
                    pattern,
                    workspaceName,
                    title,
                );
                if (!groupUpdated) {
                    return entry;
                }
                updated = true;
                return {
                    ...entry,
                    watches: nextWatches,
                };
            }

            if (!this.isSameWatch(entry, pattern, workspaceName)) {
                return entry;
            }

            updated = true;
            return {
                ...entry,
                title,
            };
        });

        return [nextEntries, updated];
    }

    private renameGroupInEntries(
        configEntries: ConfigEntry[],
        groupPath: readonly string[],
        nextName: string,
    ): [ConfigEntry[], boolean] {
        const [head, ...tail] = groupPath;
        let updated = false;

        const nextEntries = configEntries.map(entry => {
            if (typeof entry === "string" || !("groupName" in entry) || entry.groupName !== head) {
                return entry;
            }

            if (tail.length === 0) {
                updated = true;
                return {
                    ...entry,
                    groupName: nextName,
                };
            }

            const [nextWatches, childUpdated] = this.renameGroupInEntries([...entry.watches], tail, nextName);
            if (!childUpdated) {
                return entry;
            }

            updated = true;
            return {
                ...entry,
                watches: nextWatches,
            };
        });

        return [nextEntries, updated];
    }

    private removeWatchFromEntries(
        configEntries: ConfigEntry[],
        pattern: string | string[],
        workspaceName: string | undefined,
    ): [ConfigEntry[], boolean] {
        let removed = false;
        const nextEntries: ConfigEntry[] = [];

        for (const entry of configEntries) {
            if (typeof entry === "string") {
                nextEntries.push(entry);
                continue;
            }

            if ("groupName" in entry) {
                const [nextWatches, childRemoved] = this.removeWatchFromEntries([...entry.watches], pattern, workspaceName);
                if (childRemoved) {
                    removed = true;
                }
                if (nextWatches.length > 0) {
                    nextEntries.push({
                        ...entry,
                        watches: nextWatches,
                    });
                }
                continue;
            }

            if (this.isSameWatch(entry, pattern, workspaceName)) {
                removed = true;
                continue;
            }

            nextEntries.push(entry);
        }

        return [nextEntries, removed];
    }

    private removeGroupFromEntries(
        configEntries: ConfigEntry[],
        groupPath: readonly string[],
    ): [ConfigEntry[], boolean] {
        const [head, ...tail] = groupPath;
        let removed = false;
        const nextEntries: ConfigEntry[] = [];

        for (const entry of configEntries) {
            if (typeof entry === "string" || !("groupName" in entry) || entry.groupName !== head) {
                nextEntries.push(entry);
                continue;
            }

            if (tail.length === 0) {
                removed = true;
                continue;
            }

            const [nextWatches, childRemoved] = this.removeGroupFromEntries([...entry.watches], tail);
            if (childRemoved) {
                removed = true;
                if (nextWatches.length > 0) {
                    nextEntries.push({
                        ...entry,
                        watches: nextWatches,
                    });
                }
                continue;
            }

            nextEntries.push(entry);
        }

        return [nextEntries, removed];
    }

    private isSameWatch(
        entry: ConfigWatch,
        pattern: string | string[],
        workspaceName: string | undefined,
    ): boolean {
        if (entry.workspaceName !== workspaceName) {
            return false;
        }

        const entryPatterns = Array.isArray(entry.pattern) ? entry.pattern.map(normalizeConfigPath) : [normalizeConfigPath(entry.pattern)];
        const targetPatterns = Array.isArray(pattern) ? pattern.map(normalizeConfigPath) : [normalizeConfigPath(pattern)];

        if (entryPatterns.length !== targetPatterns.length) {
            return false;
        }

        return entryPatterns.every((value, index) => value === targetPatterns[index]);
    }
}
