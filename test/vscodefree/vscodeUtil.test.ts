import { clearMocks } from "../requireMock";
import * as assert from "assert";
import { testSetWorkspaceFolders } from "./testUtil";
import { getWorkspaceDir } from "../../src/vscodeUtil";

suite("vscodeUtil", () => {

    suiteSetup(() => {
        testSetWorkspaceFolders([
            {
                index: 0,
                name: "main",
                uri: {
                    fsPath: "/home/berni/main"
                } as any
            },
            {
                index: 1,
                name: "alt",
                uri: {
                    fsPath: "/home/berni/alt"
                } as any
            }
        ]);
    });

    suiteTeardown(() => {
        clearMocks();
    });

    interface TestCase {
        workspaceName: string | undefined;
        expectedWorkspaceDir: string;
    }

    test("getWorkspaceDir with workspaces", () => {
        const testCases: TestCase[] = [
            {
                workspaceName: "unkown",
                expectedWorkspaceDir: "/home/berni/main"
            },
            {
                workspaceName: undefined,
                expectedWorkspaceDir: "/home/berni/main"
            },
            {
                workspaceName: "main",
                expectedWorkspaceDir: "/home/berni/main"
            },
            {
                workspaceName: "alt",
                expectedWorkspaceDir: "/home/berni/alt"
            }
        ];

        for (const testCase of testCases) {
            const actualWorkspaceDir = getWorkspaceDir(testCase.workspaceName);
            assert.equal(actualWorkspaceDir, testCase.expectedWorkspaceDir);
        }
    });

    test("getWorkspaceDir without workspaces", () => {
        testSetWorkspaceFolders(undefined);
        assert.equal(getWorkspaceDir("main"), undefined);
    });
});