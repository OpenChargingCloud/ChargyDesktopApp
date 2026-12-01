// Pure, Electron-free security helpers used by src/main.cjs.
//
// These functions enforce the trust boundaries of the desktop app: which files
// the renderer is allowed to read/write, which external URLs may be opened, and
// which permission requests (camera) are acceptable. Keeping them here makes the
// boundary unit-testable without starting Electron (see tests/mainSecurity.test.ts).

const path = require('path');
const { pathToFileURL } = require('node:url');

function normalizePath(fileName) {

    if (typeof fileName !== "string" || fileName.trim() === "")
        return "";

    return path.resolve(fileName.replace(/^file:\/\//i, ""));

}

function isAllowedWebUrl(url) {

    try {
        const parsedUrl = new URL(url);
        return parsedUrl.protocol === "https:"  ||
               parsedUrl.protocol === "mailto:" ||
               parsedUrl.protocol === "tel:";
    }
    catch {
        return false;
    }

}

// An allow-list of normalized file paths. The renderer may only read/write a
// path that was explicitly granted (a command line file, an "open with..." file,
// or a path the user picked in a native save dialog).
function createPathAllowList() {

    const allowed = new Set();

    return {

        allow(fileName) {
            const normalizedPath = normalizePath(fileName);
            if (normalizedPath !== "")
                allowed.add(normalizedPath);
            return normalizedPath;
        },

        has(normalizedPath) {
            return allowed.has(normalizedPath);
        },

        isAllowed(fileName) {
            const normalizedPath = normalizePath(fileName);
            return normalizedPath !== "" && allowed.has(normalizedPath);
        }

    };

}

// True only for a video-only (no audio) media permission request on the main
// frame - the QR-code camera scanner. The caller still has to verify that the
// request originates from the app's own renderer.
function isVideoOnlyMediaPermission(permission, details) {

    if (permission !== "media")
        return false;

    if (details?.isMainFrame === false)
        return false;

    const mediaTypes = Array.isArray(details?.mediaTypes)
                           ? details.mediaTypes
                           : typeof details?.mediaType === "string"
                                 ? [ details.mediaType ]
                                 : [];

    return mediaTypes.includes("video") &&
          !mediaTypes.includes("audio");

}

// Extract application CLI arguments across Windows, Linux and macOS for both
// packaged builds (`<app> [args...]`) and unpackaged developer checkouts
// (`electron <app-path> [args...]`).
function extractAppCommandLineArguments(argv, isPackaged) {

    if (!Array.isArray(argv) || argv.length <= 1)
        return [];

    if (!isPackaged)
    {
        for (let i = 1; i < argv.length; i++)
        {
            const arg = argv[i];
            if (typeof arg !== "string")
                continue;

            if (arg === "-r" || arg === "--require" || arg === "--import") {
                i++;
                continue;
            }

            if (!arg.startsWith("-"))
                return argv.slice(i + 1);
        }
    }

    return argv.slice(1);

}

// Resolve absolute paths to the packaged executable and app.asar archive using
// Electron's runtime paths rather than CWD-relative or hardcoded OS paths.
function resolveApplicationHashPaths({ isPackaged, execPath, resourcesPath } = {}) {

    if (!isPackaged ||
        typeof execPath !== "string"      || execPath.trim() === "" ||
        typeof resourcesPath !== "string" || resourcesPath.trim() === "")
    {
        return {
            applicationFileName: "",
            appAsarFileName:     ""
        };
    }

    return {
        applicationFileName: path.resolve(execPath),
        appAsarFileName:     path.join(path.resolve(resourcesPath), "app.asar")
    };

}

// True only when targetUrl resolves to the exact local application HTML page.
function isAppPageUrl(targetUrl, appHtmlPath) {

    if (typeof targetUrl !== "string" || typeof appHtmlPath !== "string" || appHtmlPath.trim() === "")
        return false;

    try {
        return new URL(targetUrl).href === pathToFileURL(path.resolve(appHtmlPath)).href;
    }
    catch {
        return false;
    }

}

module.exports = {
    normalizePath,
    isAllowedWebUrl,
    createPathAllowList,
    isVideoOnlyMediaPermission,
    extractAppCommandLineArguments,
    resolveApplicationHashPaths,
    isAppPageUrl
};
