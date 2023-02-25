import assert = require("assert");
import * as vscode from "vscode";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { delay } from "../../src/common/util";
import { unwatchCmd } from "../../src/vscode/logExplorer";
import {
    executeCommand,
    findDocumentByTitle,
    getWaitIntervalMsAndSetuptTimeout,
    setupExtension,
    setupLogsBaseDir,
    startWatchByTitle,
} from "./integrationUtils";
import { createTestLogger, randomString, type TestCase, type TestLogger } from "./testCases";

const singleFileTestCase: TestCase = {
    title: "simple",
    fsSetup: baseDir => Promise.resolve({ directories: [], files: [path.join(baseDir, "simple-0.log")] }),
    logStep: async filesAndDirs => {
        const someFile = filesAndDirs.files[0];
        const lastAppended = randomString() + "\n";
        await fs.appendFile(someFile, lastAppended);
        return {
            chunk: lastAppended,
            file: someFile,
        };
    },
};

suite("StatusBarItems", function () {
    const waitIntervalMs = getWaitIntervalMsAndSetuptTimeout(this);

    let document: vscode.TextDocument | undefined;
    let logger: TestLogger | undefined;

    suiteTeardown(async () => {
        if (logger) {
            await logger.removeFilesAndDirs();
        }
        if (document) {
            await vscode.commands.executeCommand(unwatchCmd, document);
        }
    });

    test("Clear and Reset", async () => {
        const logsBaseDir = await setupLogsBaseDir();

        const extensionTestHandles = await setupExtension();
        assert(extensionTestHandles.clear.command);
        assert(extensionTestHandles.reset.command);

        await startWatchByTitle(extensionTestHandles, singleFileTestCase.title);

        document = findDocumentByTitle(singleFileTestCase.title);
        await vscode.window.showTextDocument(document, { preview: false });

        logger = await createTestLogger(logsBaseDir, singleFileTestCase);

        let initialText = "";
        for (let i = 0; i < 10; i++) {
            const { chunk } = await logger.logStep();
            initialText += chunk;
        }
        await delay(waitIntervalMs);

        assert.strictEqual(document.getText(), initialText, "initial text");

        // clear
        await executeCommand(extensionTestHandles.clear.command);
        await delay(waitIntervalMs);
        assert.strictEqual(document.getText(), "", "after clear");

        // new text is loaded
        let newText = "";
        for (let i = 0; i < 3; i++) {
            const { chunk } = await logger.logStep();
            newText += chunk;
        }
        await delay(waitIntervalMs);
        assert.strictEqual(document.getText(), newText, "new text");

        // restore
        await executeCommand(extensionTestHandles.reset.command);
        await delay(waitIntervalMs);
        assert.strictEqual(document.getText(), initialText + newText, "restore");
    });
});
