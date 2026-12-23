import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { webpack } from "webpack";
import type { WebpackPluginInstance } from "webpack";

interface BundleFreshnessModule {
    staleReason:         (rootDirectory: string) => string | null;
    BundleInputsPlugin:  new (rootDirectory: string) => WebpackPluginInstance;
}

const require = createRequire(import.meta.url);
const { BundleInputsPlugin, staleReason } = require("../build-tools/bundleFreshness.cjs") as BundleFreshnessModule;

const sources: Record<string, string> = {
    "src/ts/app.ts":                    "app",
    "src/css/chargy.scss":              "styles",
    "node_modules/.package-lock.json":  "{}"
};

let root = "";

function write(file: string, content: string): void {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
}

function sha256(content: string): string {
    return createHash("sha256").update(content).digest("hex");
}

beforeEach(() => {
    root = realpathSync.native(mkdtempSync(join(tmpdir(), "chargy-bundle-")));
    for (const [ file, content ] of Object.entries(sources))
        write(file, content);
    write("src/build/chargyApp-bundle.js", "bundle");
    write("src/css/chargy.css",            "css");
    write("src/build/.bundle-inputs",
          JSON.stringify(Object.fromEntries(Object.entries(sources).map(([ file, content ]) => [ file, sha256(content) ]))));
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe("bundleFreshness - staleReason", () => {

    it("accepts a bundle built from exactly these files, whatever their age", () => {
        // As after a checkout: written again, same content.
        write("src/ts/app.ts", "app");
        expect(staleReason(root)).toBeNull();
    });

    it.each(Object.keys(sources))("notices that %s has changed", file => {
        write(file, "other");
        expect(staleReason(root)).toBe(`${file} has changed`);
    });

    it("notices a new source file", () => {
        write("src/ts/panels/new.ts", "new");
        expect(staleReason(root)).toBe("src/ts/panels/new.ts has changed");
    });

    it("ignores what is not built into the bundle", () => {
        write("src/index.html",      "page");
        write("src/css/leaflet.css", "map");
        expect(staleReason(root)).toBeNull();
    });

    it("notices a removed source file", () => {
        rmSync(join(root, "src/ts/app.ts"));
        expect(staleReason(root)).toBe("src/ts/app.ts has changed");
    });

    it.each([ "src/build/chargyApp-bundle.js", "src/css/chargy.css" ])("notices that %s is missing", file => {
        rmSync(join(root, file));
        expect(staleReason(root)).toBe(`${file} is missing`);
    });

    it("does not trust a bundle from before the inputs were recorded, or a damaged record", () => {
        const unknown = "it is not known what the bundle was built from";
        write("src/build/.bundle-inputs", "{");
        expect(staleReason(root)).toBe(unknown);
        rmSync(join(root, "src/build/.bundle-inputs"));
        expect(staleReason(root)).toBe(unknown);
    });

});

describe("bundleFreshness - BundleInputsPlugin", () => {

    async function build(entry: string): Promise<boolean> {
        return new Promise((resolve, reject) => {
            const compiler = webpack({
                mode:     "production",
                context:  root,
                entry:    join(root, entry),
                output:   { path: join(root, "src/build"), filename: "chargyApp-bundle.js", clean: true },
                module:   { rules: [ { test: /\.scss$/, use: [ MiniCssExtractPlugin.loader, require.resolve("css-loader"), require.resolve("sass-loader") ] } ] },
                plugins:  [ new MiniCssExtractPlugin(), new BundleInputsPlugin(root) ]
            });
            compiler.run((error, stats) => {
                compiler.close(() => {
                    if (error) reject(error);
                    else       resolve(stats?.hasErrors() === false);
                });
            });
        });
    }

    it("records every source, also a style sheet that only another one uses", async () => {

        // webpack would otherwise take "sideEffects" from any package.json above the directory.
        write("package.json",          "{}");
        write("src/ts/entry.ts",       "import '../css/chargy.scss'; import { b } from './b.ts'; console.log(b);");
        write("src/ts/b.ts",           "export const b = 1;");
        write("src/css/chargy.scss",   "@use 'defaults';");
        write("src/css/_defaults.scss", "body { color: red; }");

        expect(await build("src/ts/entry.ts")).toBe(true);
        expect(Object.keys(JSON.parse(readFileSync(join(root, "src/build/.bundle-inputs"), "utf8")) as object)).toEqual(
            expect.arrayContaining([ "src/ts/entry.ts", "src/ts/b.ts", "src/css/chargy.scss", "src/css/_defaults.scss" ])
        );
        expect(staleReason(root)).toBeNull();

        write("src/css/_defaults.scss", "body { color: blue; }");
        expect(staleReason(root)).toBe("src/css/_defaults.scss has changed");

        expect(await build("src/ts/entry.ts")).toBe(true);
        expect(staleReason(root)).toBeNull();

        // A build that fails leaves the bundle stale.
        write("src/css/_defaults.scss", "body { color: green;");
        expect(await build("src/ts/entry.ts")).toBe(false);
        expect(staleReason(root)).toBe("src/css/_defaults.scss has changed");

    });

});
