import { createRequire }          from "node:module";
import { isAbsolute, join, resolve } from "node:path";
import { pathToFileURL }          from "node:url";
import { describe, expect, test } from "vitest";

const require = createRequire(import.meta.url);

type PathAllowList = {
    allow(fileName: string): string;
    has(normalizedPath: string): boolean;
    isAllowed(fileName: string): boolean;
};

type ApplicationHashPaths = {
    applicationFileName: string;
    appAsarFileName: string;
};

type MainSecurityModule = {
    normalizePath: (fileName: unknown) => string;
    isAllowedWebUrl: (url: string) => boolean;
    createPathAllowList: () => PathAllowList;
    isVideoOnlyMediaPermission: (permission: string, details: unknown) => boolean;
    extractAppCommandLineArguments: (argv: unknown, isPackaged: boolean) => string[];
    resolveApplicationHashPaths: (options?: { isPackaged?: boolean; execPath?: string; resourcesPath?: string }) => ApplicationHashPaths;
    isAppPageUrl: (targetUrl: unknown, appHtmlPath: unknown) => boolean;
};

const {
    normalizePath,
    isAllowedWebUrl,
    createPathAllowList,
    isVideoOnlyMediaPermission,
    extractAppCommandLineArguments,
    resolveApplicationHashPaths,
    isAppPageUrl
} = require("../src/mainSecurity.cjs") as MainSecurityModule;

describe("mainSecurity - normalizePath", () => {

    test("returns empty string for non-strings and blanks", () => {
        expect(normalizePath(undefined)).toBe("");
        expect(normalizePath(null)).toBe("");
        expect(normalizePath("")).toBe("");
        expect(normalizePath("   ")).toBe("");
    });

    test("resolves to an absolute path and strips a file:// prefix", () => {
        const resolved = normalizePath("some/relative/record.chargy");
        expect(isAbsolute(resolved)).toBe(true);

        expect(normalizePath("file:///tmp/record.chargy")).toBe(normalizePath("/tmp/record.chargy"));
    });

});

describe("mainSecurity - isAllowedWebUrl", () => {

    test("permits https, mailto and tel", () => {
        expect(isAllowedWebUrl("https://example.com")).toBe(true);
        expect(isAllowedWebUrl("mailto:info@example.com")).toBe(true);
        expect(isAllowedWebUrl("tel:+49123456")).toBe(true);
    });

    test("rejects http, file, javascript and garbage", () => {
        expect(isAllowedWebUrl("http://example.com")).toBe(false);
        expect(isAllowedWebUrl("file:///etc/passwd")).toBe(false);
        expect(isAllowedWebUrl("javascript:alert(1)")).toBe(false);
        expect(isAllowedWebUrl("not a url")).toBe(false);
    });

});

describe("mainSecurity - createPathAllowList", () => {

    test("only a granted path is allowed", () => {
        const list = createPathAllowList();

        expect(list.isAllowed("records/a.chargy")).toBe(false);

        const normalized = list.allow("records/a.chargy");

        expect(list.has(normalized)).toBe(true);
        expect(list.isAllowed("records/a.chargy")).toBe(true);
        expect(list.isAllowed("records/b.chargy")).toBe(false);
    });

    test("granting equivalent paths is deduplicated and blanks are ignored", () => {
        const list = createPathAllowList();

        expect(list.allow("")).toBe("");
        expect(list.has("")).toBe(false);

        const viaPlain = list.allow("/tmp/x.chargy");
        const viaFileUrl = normalizePath("file:///tmp/x.chargy");
        expect(list.has(viaFileUrl)).toBe(true);
        expect(viaFileUrl).toBe(viaPlain);
    });

});

describe("mainSecurity - isVideoOnlyMediaPermission", () => {

    test("permits a video-only media request on the main frame", () => {
        expect(isVideoOnlyMediaPermission("media", { mediaTypes: [ "video" ] })).toBe(true);
        expect(isVideoOnlyMediaPermission("media", { mediaType: "video" })).toBe(true);
        expect(isVideoOnlyMediaPermission("media", { mediaTypes: [ "video" ], isMainFrame: true })).toBe(true);
    });

    test("rejects audio, non-media, subframes and empty media types", () => {
        expect(isVideoOnlyMediaPermission("media", { mediaTypes: [ "video" ] })).toBe(true);
        expect(isVideoOnlyMediaPermission("media", { mediaTypes: [ "video", "audio" ] })).toBe(false);
        expect(isVideoOnlyMediaPermission("geolocation", { mediaTypes: [ "video" ] })).toBe(false);
        expect(isVideoOnlyMediaPermission("media", { mediaTypes: [ "video" ], isMainFrame: false })).toBe(false);
        expect(isVideoOnlyMediaPermission("media", {})).toBe(false);
    });

});

describe("mainSecurity - extractAppCommandLineArguments", () => {

    test("drops the app path in unpackaged dev runs across Windows, Linux and macOS", () => {
        expect(extractAppCommandLineArguments([ "D:\\app\\electron.exe", ".", "--inspect", "record.chargy" ], false))
            .toEqual([ "--inspect", "record.chargy" ]);
        expect(extractAppCommandLineArguments([ "/usr/bin/electron", ".", "--nogui", "record.chargy" ], false))
            .toEqual([ "--nogui", "record.chargy" ]);
        expect(extractAppCommandLineArguments([ "/Applications/Electron.app/Contents/MacOS/Electron", "/repo/app", "--lang", "de", "record.chargy" ], false))
            .toEqual([ "--lang", "de", "record.chargy" ]);
        expect(extractAppCommandLineArguments([ "/usr/bin/electron", "-r", "/node_modules/playwright-core/lib/server/electron/loader.js", "--inspect=0", "--remote-debugging-port=0", "--no-sandbox", ".", "--user-data-dir=/tmp/profile", "record.chargy" ], false))
            .toEqual([ "--user-data-dir=/tmp/profile", "record.chargy" ]);
        expect(extractAppCommandLineArguments([ "/usr/bin/electron", "--version" ], false))
            .toEqual([ "--version" ]);
    });

    test("preserves all arguments after argv[0] in packaged builds", () => {
        expect(extractAppCommandLineArguments([ "C:\\Program Files\\Chargy\\Chargy.exe", "record.chargy" ], true))
            .toEqual([ "record.chargy" ]);
        expect(extractAppCommandLineArguments([ "/opt/Chargy/chargy", "--nogui", "record.chargy" ], true))
            .toEqual([ "--nogui", "record.chargy" ]);
        expect(extractAppCommandLineArguments([], true)).toEqual([]);
    });

});

describe("mainSecurity - resolveApplicationHashPaths", () => {

    test("returns empty paths for unpackaged runs", () => {
        expect(resolveApplicationHashPaths({
            isPackaged:    false,
            execPath:      "/usr/bin/electron",
            resourcesPath: "/repo/resources"
        })).toEqual({
            applicationFileName: "",
            appAsarFileName:     ""
        });
    });

    test("resolves absolute executable and app.asar paths for packaged runs", () => {
        const result = resolveApplicationHashPaths({
            isPackaged:    true,
            execPath:      "Chargy.exe",
            resourcesPath: "resources"
        });

        expect(isAbsolute(result.applicationFileName)).toBe(true);
        expect(result.applicationFileName).toBe(resolve("Chargy.exe"));
        expect(result.appAsarFileName).toBe(join(resolve("resources"), "app.asar"));
    });

});

describe("mainSecurity - isAppPageUrl", () => {

    test("accepts only the exact local application HTML page, including paths with spaces", () => {
        const appHtmlPath = resolve("Program Files", "Chargy Desktop", "src", "index.html");
        const exactUrl    = pathToFileURL(appHtmlPath).href;
        const siblingUrl  = pathToFileURL(resolve("Program Files", "Chargy Desktop", "src", "other.html")).href;

        expect(isAppPageUrl(exactUrl, appHtmlPath)).toBe(true);
        expect(isAppPageUrl(siblingUrl, appHtmlPath)).toBe(false);
        expect(isAppPageUrl("https://example.com", appHtmlPath)).toBe(false);
        expect(isAppPageUrl("not a url", appHtmlPath)).toBe(false);
    });

});
