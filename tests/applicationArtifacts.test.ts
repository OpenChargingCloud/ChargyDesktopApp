import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import type { IApplicationArtifact } from "@open-charging-cloud/chargy-gui";

interface ArtifactsModule {
    collectApplicationArtifacts:    (rootDirectory: string) => Promise<IApplicationArtifact[]>;
    verificationReportSaveOptions:  (fileName: unknown) => { fileName: string; filters: { name: string; extensions: string[] }[] };
}

const require = createRequire(import.meta.url);
const {
    collectApplicationArtifacts,
    verificationReportSaveOptions
} = require("../src/applicationArtifacts.cjs") as ArtifactsModule;

const directories: string[] = [];

afterEach(() => {
    for (const directory of directories.splice(0))
        rmSync(directory, { recursive: true, force: true });
});

describe("applicationArtifacts - collectApplicationArtifacts", () => {

    it("lists what decides what the application does, and nothing else", async () => {

        const root = mkdtempSync(join(tmpdir(), "chargy-artifacts-"));
        directories.push(root);
        for (const directory of [ "build", "ts", "images" ])
            mkdirSync(join(root, directory));
        writeFileSync(join(root, "main.cjs"),            "main");
        writeFileSync(join(root, "build", "app.js"),     "bundle");
        writeFileSync(join(root, "build", "app.js.map"), "{}");
        writeFileSync(join(root, "ts", "local.json"),    "{}");
        writeFileSync(join(root, "images", "logo.png"),  "png");

        const artifacts = await collectApplicationArtifacts(root);

        expect(artifacts.map(artifact => artifact.path)).toEqual([ "build/app.js", "main.cjs" ]);
        expect(artifacts[1]).toEqual({
            path:    "main.cjs",
            bytes:   4,
            sha256:  createHash("sha256").update("main").digest("hex"),
            sha512:  createHash("sha512").update("main").digest("hex")
        });

    });

    it("covers the main process, the preload script and the page of this application", async () => {

        const paths = (await collectApplicationArtifacts(fileURLToPath(new URL("../src", import.meta.url)))).map(artifact => artifact.path);

        expect(paths).toEqual(expect.arrayContaining([ "index.html", "main.cjs", "mainSecurity.cjs", "preload.cjs" ]));

    });

});

describe("applicationArtifacts - verificationReportSaveOptions", () => {

    it("proposes the name of a report export and filters by its extension", () => {
        expect(verificationReportSaveOptions("verification.vepl")).toEqual({
            fileName: "verification.vepl",
            filters:  [ { name: "Verification Evidence Package (long-term)", extensions: [ "vepl" ] } ]
        });
    });

    it.each([ "../verification.vep", "a/b.vep", "C:\\x.vep", "verification.exe", ".vep", "", "x.constructor", null, undefined, 42 ])("refuses %s", fileName => {
        expect(() => verificationReportSaveOptions(fileName)).toThrow("Invalid verification report file name.");
    });

});
