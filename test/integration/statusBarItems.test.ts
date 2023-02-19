import * as path from "path";
import assert = require("assert");
import * as vscode from "vscode";
import * as fs from "fs/promises";
import { ExtensionTestHandles } from "../../src/extension";
import {
    executeCommand,
    findItemByTitle,
    getWaitIntervalMsAndSetuptTimeout,
    setupExtension,
    setupLogsBaseDir,
} from "./integrationUtils";
import { delay } from "../../src/common/util";
import { fromLogUri } from "../../src/vscode/logUri";
import { unwatchCmd } from "../../src/vscode/logExplorer";

suite("StatusBarItems", function () {
    let logFilePath: string;
    let extensionTestHandles: ExtensionTestHandles;
    const waitIntervalMs = getWaitIntervalMsAndSetuptTimeout(this);

    suiteSetup(async () => {
        const logsBaseDir = await setupLogsBaseDir();
        logFilePath = path.join(logsBaseDir, "simple-0.log");
        await fs.writeFile(logFilePath, "", { encoding: "utf8" });

        extensionTestHandles = await setupExtension();

        const item = await findItemByTitle(extensionTestHandles.treeDataProvider, "simple");
        const treeItem = await extensionTestHandles.treeDataProvider.getTreeItem(item);
        assert(treeItem.command);
        await executeCommand(treeItem.command);
    });

    suiteTeardown(() => {});

    test("Clear and Reset", async () => {
        const document = vscode.workspace.textDocuments.find(doc => fromLogUri(doc.uri).title === "simple");
        assert(document);

        const someText = Array.from({ length: 10 })
            .map((_, i) => `Line ${i}`)
            .join("\n");
        await fs.writeFile(logFilePath, someText);
        await delay(waitIntervalMs);

        assert.strictEqual(document.getText(), someText);

        assert(extensionTestHandles.clear.command);
        await executeCommand(extensionTestHandles.clear.command);
        await delay(waitIntervalMs);

        assert.strictEqual(document.getText(), "");

        assert(extensionTestHandles.reset.command);
        await executeCommand(extensionTestHandles.reset.command);
        await delay(waitIntervalMs);

        assert.strictEqual(document.getText(), someText);

        await vscode.commands.executeCommand(unwatchCmd, document);
    });
});
