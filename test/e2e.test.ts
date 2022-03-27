import assert = require("assert");
import * as vscode from "vscode";
import { delay } from "../src/common/util";
import { promises as fs, PathLike, constants as fsConstants } from "fs";
import * as path from "path";
import { encode } from "iconv-lite";
import * as inspector from "inspector";

const characters =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 \t" +
    "~€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ¡¢£¤¥¦§¨©ª«¬®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ×ØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõö÷øùúûüýþÿ";

function randomString() {
    const len = 20 + Math.round(Math.random() * 100);
    const charCodes = new Array<number>(len);
    for (let i = 0; i < charCodes.length; i++) {
        charCodes[i] = characters.charCodeAt(Math.floor(Math.random() * characters.length));
    }
    return String.fromCharCode(...charCodes);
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

function testCase(
    name: string,
    fsSetup: (baseDir: string) => Promise<FilesAndDirectories>,
    logStep: (filesAndDirs: FilesAndDirectories) => Promise<string>,
) {
    test("Smoke test " + name, async function () {
        let waitIntervalMs: number;
        if (process.env["CI"]) {
            waitIntervalMs = 1000;
            this.timeout(20000);
        } else {
            waitIntervalMs = 200;
            if (inspector.url()) {
                this.timeout(0);
            } else {
                this.timeout(5000);
            }
        }

        const workspaceRoot = vscode.workspace.workspaceFolders?.[0];
        assert(workspaceRoot);
        const logsBaseDir = path.resolve(workspaceRoot.uri.fsPath, "log");
        if (await exists(logsBaseDir)) {
            await deleteContents(logsBaseDir);
        } else {
            await fs.mkdir(logsBaseDir);
        }

        // makes logExplorer set __logViewer$logExplorerAndTreeView
        global.__logViewer$testing = true;

        const extension = vscode.extensions.getExtension("berublan.vscode-log-viewer");
        assert(extension);
        await extension.activate();

        const { logExplorer, treeView } = global.__logViewer$logExplorerAndTreeView;

        const first = logExplorer.getChildren()?.find(x => x.kind === "watch" && x.title === name);
        assert(first);
        await treeView.reveal(first, { select: true, expand: true });

        const command = logExplorer.getTreeItem(first).command;
        assert(command);
        assert(command.arguments);
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
        await vscode.commands.executeCommand(command.command, ...command.arguments);
        assert(logExplorer.getTreeItem(first).contextValue == "watching");

        const textEditor = vscode.window.activeTextEditor;
        assert(textEditor);
        assert.strictEqual(textEditor.document.getText(), "no matching file found");

        const filesAndDirs = await fsSetup(logsBaseDir);

        for (let i = 0; i < 10; i++) {
            const expectedLastText = await logStep(filesAndDirs);
            await delay(waitIntervalMs);
            const documentText = textEditor.document.getText();
            assert(
                documentText.endsWith(expectedLastText),
                `"${documentText}" didn't end with "${expectedLastText}"`,
            );
        }

        await deleteContents(logsBaseDir);
        await delay(waitIntervalMs);

        assert.strictEqual(textEditor.document.getText(), "no matching file found");

        // FIXME: is there any way to invoke context menu actions from here?
        await vscode.commands.executeCommand("logviewer.unwatchAll");
        assert(logExplorer.getTreeItem(first).contextValue == null);
    });
}

function elementAtRandom<T>(xs: readonly T[]): T {
    return xs[Math.floor(Math.random() * xs.length)];
}

suite("E2E", () => {
    testCase(
        "simple",
        baseDir => createSomeFilesAndDirectories(baseDir),
        async filesAndDirs => {
            const someFile = elementAtRandom(filesAndDirs.files);
            const lastAppended = randomString() + "\n";
            await fs.appendFile(someFile, lastAppended);
            return lastAppended;
        },
    );

    testCase(
        "encoding",
        baseDir => createSomeFilesAndDirectories(baseDir),
        async filesAndDirs => {
            const someFile = elementAtRandom(filesAndDirs.files);
            const lastAppended = randomString() + "\n";
            const encoded = encode(lastAppended, "win1252");
            await fs.appendFile(someFile, encoded);
            return lastAppended;
        },
    );

    testCase(
        "multipattern",
        async baseDir => {
            const aDir = path.join(baseDir, "a");
            await fs.mkdir(aDir);
            const bDir = path.join(baseDir, "b");
            await fs.mkdir(bDir);
            const aFilesAndDirs = await createSomeFilesAndDirectories(aDir);
            const bFilesAndDirs = await createSomeFilesAndDirectories(bDir);
            return {
                files: aFilesAndDirs.files.concat(bFilesAndDirs.files),
                directories: aFilesAndDirs.directories.concat(bFilesAndDirs.directories),
            };
        },
        async filesAndDirs => {
            const someFile = elementAtRandom(filesAndDirs.files);
            const lastAppended = randomString() + "\n";
            await fs.appendFile(someFile, lastAppended);
            return lastAppended;
        },
    );
});
