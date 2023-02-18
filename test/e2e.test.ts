import assert = require("assert");
import * as fs from "fs/promises";
import { encode } from "iconv-lite";
import * as inspector from "inspector";
import * as path from "path";
import * as vscode from "vscode";
import { delay } from "../src/common/util";
import type { ExtensionTestHandles } from "../src/extension";
import { unwatchCmd } from "../src/vscode/logExplorer";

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

function randomFileName() {
    const str = Math.random().toString(16);
    if (str.length === 1) {
        // in case of 0 or 1
        return str;
    }
    return str.substring(2);
}

async function createSomeFilesAndDirectories(
    rootDir: string,
    filePrefix: string,
): Promise<FilesAndDirectories> {
    const step = async (dir: string, num: number, accDirs: string[], accFiles: string[]) => {
        // folders
        for (let i = 0; i < num; i++) {
            const subDir = path.join(dir, randomFileName());
            await fs.mkdir(subDir);
            accDirs.push(subDir);
            void step(subDir, num - 1, accDirs, accFiles);
        }

        // one file per level
        const file = path.join(dir, `${filePrefix}-${randomFileName()}.log`);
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

interface TestCase {
    name: string;
    fsSetup: (baseDir: string) => Promise<FilesAndDirectories>;
    logStep: (filesAndDirs: FilesAndDirectories) => Promise<string>;
}

function elementAtRandom<T>(xs: readonly T[]): T {
    return xs[Math.floor(Math.random() * xs.length)];
}

const testCases: TestCase[] = [
    {
        name: "simple",
        fsSetup: baseDir => createSomeFilesAndDirectories(baseDir, "simple"),
        logStep: async filesAndDirs => {
            const someFile = elementAtRandom(filesAndDirs.files);
            const lastAppended = randomString() + "\n";
            await fs.appendFile(someFile, lastAppended);
            return lastAppended;
        },
    },
    {
        name: "encoding",
        fsSetup: baseDir => createSomeFilesAndDirectories(baseDir, "encoding"),
        logStep: async filesAndDirs => {
            const someFile = elementAtRandom(filesAndDirs.files);
            const lastAppended = randomString() + "\n";
            const encoded = encode(lastAppended, "win1252");
            await fs.appendFile(someFile, encoded);
            return lastAppended;
        },
    },
    {
        name: "multipattern",
        fsSetup: async baseDir => {
            const aDir = path.join(baseDir, "a");
            await fs.mkdir(aDir);
            const bDir = path.join(baseDir, "b");
            await fs.mkdir(bDir);
            const aFilesAndDirs = await createSomeFilesAndDirectories(aDir, "multipattern");
            const bFilesAndDirs = await createSomeFilesAndDirectories(bDir, "multipattern");
            return {
                files: aFilesAndDirs.files.concat(bFilesAndDirs.files),
                directories: aFilesAndDirs.directories.concat(bFilesAndDirs.directories),
            };
        },
        logStep: async filesAndDirs => {
            const someFile = elementAtRandom(filesAndDirs.files);
            const lastAppended = randomString() + "\n";
            await fs.appendFile(someFile, lastAppended);
            return lastAppended;
        },
    },
];

async function runTestCase(
    testCase: TestCase,
    { treeDataProvider }: ExtensionTestHandles,
    logsBaseDir: string,
    waitIntervalMs: number,
) {
    const item = (await treeDataProvider.getChildren())?.find(
        x => x.kind === "watch" && x.title === testCase.name,
    );
    assert(item, `item not found for "${testCase.name}"`);

    const command = (await treeDataProvider.getTreeItem(item)).command;
    assert(command, `no command for "${testCase.name}"`);
    assert(command.arguments, `no command arguments for "${testCase.name}"`);

    // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
    await vscode.commands.executeCommand(command.command, ...command.arguments);
    {
        const treeItem = await treeDataProvider.getTreeItem(item);
        assert(
            treeItem.contextValue == "watching",
            `treeItem.contextValue for "${testCase.name}" not "watching"`,
        );
    }

    const textEditor = vscode.window.activeTextEditor;
    assert(textEditor, `no text editor for "${testCase.name}"`);
    assert.strictEqual(textEditor.document.getText(), "no matching file found");

    const filesAndDirs = await testCase.fsSetup(logsBaseDir);

    for (let i = 0; i < 10; i++) {
        const expectedText = await testCase.logStep(filesAndDirs);
        await delay(waitIntervalMs);
        const documentText = textEditor.document.getText();
        assert(
            documentText.endsWith(expectedText),
            `"${documentText}" didn't end with "${expectedText}" for "${testCase.name}"`,
        );
    }

    for (const f of filesAndDirs.files) {
        await fs.rm(f, { force: true });
    }
    for (const d of filesAndDirs.directories) {
        await fs.rm(d, { recursive: true, force: true });
    }

    await delay(waitIntervalMs);

    assert.strictEqual(textEditor.document.getText(), "no matching file found");

    // FIXME: is there any way to invoke context menu actions from here?
    await vscode.commands.executeCommand(unwatchCmd, textEditor.document);

    {
        const treeItem = await treeDataProvider.getTreeItem(item);
        assert.strictEqual(treeItem.contextValue, undefined);
    }
}

suite("E2E", () => {
    test("Smoke test", async function () {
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
        await fs.rm(logsBaseDir, { recursive: true, force: true });
        await fs.mkdir(logsBaseDir, { recursive: true });

        const extension = vscode.extensions.getExtension("berublan.vscode-log-viewer");
        assert(extension);
        const extensionTestHandles = (await extension.activate()) as unknown as ExtensionTestHandles;

        // reveal tree view
        {
            const items = await extensionTestHandles.treeDataProvider.getChildren(undefined);
            assert(items);
            await extensionTestHandles.treeView.reveal(items[0]);
        }

        let testCasesDone = false;
        // change the active document randomly to verify it doesn't affect the watching logic
        const changeActiveEditorPromise = (async () => {
            while (!testCasesDone) {
                await delay(waitIntervalMs);
                if (vscode.window.visibleTextEditors.length) {
                    const randomTextDocument = elementAtRandom(vscode.workspace.textDocuments);
                    await vscode.window.showTextDocument(randomTextDocument);
                }
            }
        })();

        if (vscode.version < "1.75.0") {
            // workaround for these versions where running all test cases concurrently
            // causes "Could NOT open editor for ..." errors
            // it feels like it may be a bug in vscode that was fixed on 1.75
            this.timeout(this.timeout() * 3);
            for (const testCase of testCases) {
                await runTestCase(testCase, extensionTestHandles, logsBaseDir, waitIntervalMs);
            }
        } else {
            await Promise.all(
                testCases.map(testCase =>
                    runTestCase(testCase, extensionTestHandles, logsBaseDir, waitIntervalMs),
                ),
            );
        }
        testCasesDone = true;
        await changeActiveEditorPromise;
    });
});
