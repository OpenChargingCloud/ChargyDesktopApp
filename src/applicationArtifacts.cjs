// Pure, Electron-free helpers behind the verification reports of the renderer:
// which files this build consists of, and under which name a report is saved.
// See documentation/VerificationReports.md and tests/applicationArtifacts.test.ts.

const crypto  = require('crypto');
const fs      = require('fs');
const path    = require('path');

// Everything that decides what the application does or shows. Pictures, fonts
// and source maps do not, and the TypeScript sources are part of the bundle.
const artifactExtensions   = new Set([ '.cjs', '.js', '.mjs', '.wasm', '.html', '.css', '.json', '.conf' ]);
const skippedDirectories   = new Set([ 'ts' ]);

const reportExtensions     = Object.freeze({
    '.vep':    'Verification Evidence Package',
    '.vepl':   'Verification Evidence Package (long-term)',
    '.mcbor':  'Metrological CBOR',
    '.json':   'JSON'
});

async function listArtifactPaths(rootDirectory, relativeDirectory = '') {

    const paths = [];

    for (const entry of await fs.promises.readdir(path.join(rootDirectory, relativeDirectory), { withFileTypes: true }))
    {

        const relativePath = relativeDirectory === '' ? entry.name : `${relativeDirectory}/${entry.name}`;

        if (entry.isDirectory())
        {
            if (!skippedDirectories.has(relativePath))
                paths.push(...await listArtifactPaths(rootDirectory, relativePath));
        }

        else if (entry.isFile() && artifactExtensions.has(path.extname(entry.name).toLowerCase()))
            paths.push(relativePath);

    }

    return paths;

}

// Size and digests of every such file below the given directory, with paths
// relative to it. Electron reads the files within an app.asar the same way, so
// the paths of an installed application and of a checkout are the same.
async function collectApplicationArtifacts(rootDirectory) {

    const artifacts = [];

    for (const relativePath of (await listArtifactPaths(rootDirectory)).sort())
    {
        const data = await fs.promises.readFile(path.join(rootDirectory, relativePath));
        artifacts.push({
            path:    relativePath,
            bytes:   data.byteLength,
            sha256:  crypto.createHash('sha256').update(data).digest('hex'),
            sha512:  crypto.createHash('sha512').update(data).digest('hex')
        });
    }

    return artifacts;

}

// What the save dialog proposes. The name comes from the renderer, so it is a
// plain file name with a known extension or it is refused; the directory and
// the final name are chosen by the user in the native dialog.
function verificationReportSaveOptions(fileName) {

    const extension = typeof fileName === 'string' ? path.extname(fileName) : '';

    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(String(fileName)) || !Object.hasOwn(reportExtensions, extension))
        throw new Error('Invalid verification report file name.');

    return {
        fileName,
        filters: [ { name: reportExtensions[extension], extensions: [ extension.slice(1) ] } ]
    };

}

module.exports = {
    collectApplicationArtifacts,
    verificationReportSaveOptions
};
