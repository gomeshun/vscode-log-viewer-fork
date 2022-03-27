import assert = require("assert");
import * as vscode from "vscode";
import { delay } from "../src/common/util";
import { promises as fs, PathLike, constants as fsConstants } from "fs";
import * as path from "path";

function randomString() {
    return Math.random().toString(36).substring(2);
}

interface FilesAndDirectories {
    files: string[];
    directories: string[];
}

async function createSomeFilesAndDirectories(rootDir: string): Promise<FilesAndDirectories> {
    const step = async (dir: string, num: number, accDirs: string[], accFiles: string[]) => {
        // folders
        for (let i = 0; i < num; i++) {
            const subDir = path.join(dir, randomString());
            await fs.mkdir(subDir);
            accDirs.push(subDir);
            void step(subDir, num - 1, accDirs, accFiles);
        }

        // one file per level
        const file = path.join(dir, randomString() + ".log");
        accFiles.push(file);
    };
    const files: string[] = [];
    const directories: string[] = [];
    await step(rootDir, 3, directories, files);
    return {
        files,
        directories,
    };
}

async function exists(p: PathLike) {
    try {
        await fs.access(p, fsConstants.F_OK);
        return true;
    } catch {
        return false;
    }
}

async function deleteContents(dir: string): Promise<void> {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const x = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            await deleteContents(x);
            await fs.rmdir(x);
        } else {
            await fs.unlink(x);
        }
    }
}

suite("E2E", () => {
    test("Smoke test", async function () {
        const workspaceRoot = vscode.workspace.workspaceFolders?.[0];
        assert(workspaceRoot);
        const logDir = path.resolve(workspaceRoot.uri.fsPath, "log");
        if (await exists(logDir)) {
            await deleteContents(logDir);
        } else {
            await fs.mkdir(logDir);
        }

        // makes logExplorer set __logViewer$logExplorerAndTreeView
        global.__logViewer$testing = true;

        const extension = vscode.extensions.getExtension("berublan.vscode-log-viewer");
        assert(extension);
        await extension.activate();

        const { logExplorer, treeView } = global.__logViewer$logExplorerAndTreeView;

        const first = logExplorer.getChildren()?.[0];
        assert(first);
        await treeView.reveal(first, { select: true, expand: true });

        const command = logExplorer.getTreeItem(first).command;
        assert(command);
        assert(command.arguments);
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        await vscode.commands.executeCommand(command.command, ...command.arguments);

        const textEditor = vscode.window.activeTextEditor;
        assert(textEditor);
        assert.strictEqual(textEditor.document.getText(), "no matching file found");

        const filesAndDirs = await createSomeFilesAndDirectories(logDir);

        let waitIntervalMs: number;
        if (process.env["CI"]) {
            waitIntervalMs = 1000;
            this.timeout(20000);
        } else {
            waitIntervalMs = 200;
            this.timeout(5000);
        }

        for (let i = 0; i < 10; i++) {
            const someFile = filesAndDirs.files[Math.floor(Math.random() * filesAndDirs.files.length)];
            const lastAppended = randomString() + "\n";
            await fs.appendFile(someFile, lastAppended);
            await delay(waitIntervalMs);
            const documentText = textEditor.document.getText();
            assert(
                documentText.endsWith(lastAppended),
                `"${documentText}" didn't end with "${lastAppended}"`,
            );
        }

        await deleteContents(logDir);
        await delay(waitIntervalMs);

        assert.strictEqual(textEditor.document.getText(), "no matching file found");
    });
});
