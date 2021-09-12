import * as esbuild from "esbuild";
import * as path from "path";
import * as fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {"development"|"production"} */
const mode = process.env.NODE_ENV ?? "development";
const watch = Boolean(process.env.WATCH);

const outdir = path.join(__dirname, "dist");

fs.rmSync(outdir, { recursive: true, force: true });

function afterBuild() {
    console.log("DONE");
}

esbuild
    .build({
        bundle: true,
        target: ["node14"],
        platform: "node",
        outdir,
        define: {
            "process.env.NODE_ENV": JSON.stringify(mode),
            DEVELOPMENT: JSON.stringify(mode === "development"),
        },
        sourcemap: mode === "development" ? "inline" : undefined,
        watch: watch && {
            onRebuild: () => {
                // for problemMatcher, so that preLaunchTask works properly
                console.log("REBUILD DONE");
            },
        },
        minify: mode === "production",
        entryPoints: [path.join(__dirname, "src/extension.ts")],
        external: ["vscode"],
    })
    .catch(() => process.exit(1));
