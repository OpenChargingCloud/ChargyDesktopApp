'use strict';

/**
 * Keeps "npm start" from showing the page of this checkout with the script and styles of an
 * older one. src/build and src/css/chargy.css are generated and not in Git, so a "git pull"
 * renews src/index.html but not them.
 *
 * Every build records the digests of the files that decide what it produces. Before a start
 * they are compared, and the bundle is built again only when it is missing or one differs.
 */

const { spawnSync }  = require('node:child_process');
const { createHash } = require('node:crypto');
const { existsSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const path           = require('node:path');

const inputsFile = 'src/build/.bundle-inputs';
const outputs    = [ 'src/build/chargyApp-bundle.js', 'src/css/chargy.css' ];

// Whole directories, read before the build starts, so that new and removed files count too.
// Whatever the bundle takes from another place in the project has to be added here.
const inputDirectories = [
    { directory: 'src/ts',       files: /\.ts$/    },
    { directory: 'src/css',      files: /\.scss$/  },
    { directory: 'src/images',   files: /./        },
    { directory: 'src/trust',    files: /\.jsonl$/ },
    { directory: 'build-tools',  files: /\.cjs$/   }
];

// The last one is what npm really installed: a later "npm install" is a change as well.
const inputFiles = [ 'webpack.config.cjs', 'tsconfig.json', 'package.json', 'package-lock.json', 'node_modules/.package-lock.json' ];

/** @returns {Record<string, string>} the SHA-256 digest of every existing input */
function collectInputs(rootDirectory) {

    const files = [ ...inputFiles ];

    for (const { directory, files: pattern } of inputDirectories) {
        const absolute = path.join(rootDirectory, directory);
        if (existsSync(absolute))
            for (const entry of readdirSync(absolute, { recursive: true, withFileTypes: true }))
                if (entry.isFile() && pattern.test(entry.name))
                    files.push(path.relative(rootDirectory, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
    }

    return Object.fromEntries(
        files.sort().
              filter(file => existsSync(path.join(rootDirectory, file))).
              map   (file => [ file, createHash('sha256').update(readFileSync(path.join(rootDirectory, file))).digest('hex') ])
    );

}

/** Webpack plugin: writes down what a successful build was made from. */
class BundleInputsPlugin {

    constructor(rootDirectory) {
        this.rootDirectory = rootDirectory;
    }

    apply(compiler) {

        let inputs = {};

        // Before the build reads them, so that a file saved meanwhile counts as changed.
        compiler.hooks.compile.tap('BundleInputsPlugin', () => {
            inputs = collectInputs(this.rootDirectory);
        });

        compiler.hooks.done.tap('BundleInputsPlugin', stats => {
            if (!stats.hasErrors())
                writeFileSync(path.join(this.rootDirectory, inputsFile), JSON.stringify(inputs, null, 2));
        });

    }

}

/**
 * @param {string} rootDirectory
 * @returns {string | null} why the bundle has to be built again, or null when it is up to date
 */
function staleReason(rootDirectory) {

    for (const output of outputs)
        if (!existsSync(path.join(rootDirectory, output)))
            return `${output} is missing`;

    let recorded;
    try {
        recorded = JSON.parse(readFileSync(path.join(rootDirectory, inputsFile), 'utf8'));
    }
    catch {
        return 'it is not known what the bundle was built from';
    }

    const current = collectInputs(rootDirectory);

    for (const file of new Set([ ...Object.keys(recorded), ...Object.keys(current) ]))
        if (recorded[file] !== current[file])
            return `${file} has changed`;

    return null;

}

function ensureBundle(rootDirectory) {

    const reason = staleReason(rootDirectory);
    if (reason === null)
        return 0;

    console.log(`Building the bundle first, because ${reason}...`);

    const { status } = spawnSync('npm run bundle', { cwd: rootDirectory, shell: true, stdio: 'inherit' });
    if (status !== 0)
        console.error('The bundle could not be built. After an update of the sources, run "npm install" first.');

    return status ?? 1;

}

module.exports = { BundleInputsPlugin, staleReason };

if (require.main === module)
    process.exitCode = ensureBundle(path.resolve(__dirname, '..'));
