import { spawn }                from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire }        from 'node:module';
import { tmpdir }               from 'node:os';
import { join }                 from 'node:path';
import { expect, test }         from '@playwright/test';
import { fixturePath, repoRoot } from './electronApp.js';

const require = createRequire(import.meta.url);
const electronExecutable = require('electron') as string;

interface PackageJsonVersion {
    readonly version: string;
}

interface CliJsonRow {
    readonly session: number;
    readonly status:  string;
    readonly text:    string;
    readonly message: string;
}

interface CliRunResult {
    readonly exitCode: number | null;
    readonly stdout:   string;
    readonly stderr:   string;
}

const packageJson = JSON.parse(
    readFileSync(join(repoRoot, 'package.json'), 'utf8')
) as PackageJsonVersion;

async function runElectronCli(cliArgs: readonly string[]): Promise<CliRunResult> {
    const profileDir = mkdtempSync(join(tmpdir(), 'chargy-cli-e2e-'));
    try {
        return await new Promise<CliRunResult>((resolvePromise, rejectPromise) => {
            const child = spawn(
                electronExecutable,
                [
                    '--no-sandbox',
                    '--disable-gpu-sandbox',
                    '--disable-dev-shm-usage',
                    repoRoot,
                    `--user-data-dir=${profileDir}`,
                    ...cliArgs
                ],
                {
                    cwd: repoRoot,
                    env: {
                        ...process.env,
                        LANG: 'en_US.UTF-8'
                    },
                    stdio: [ 'ignore', 'pipe', 'pipe' ]
                }
            );

            let stdout = '';
            let stderr = '';
            child.stdout.setEncoding('utf8');
            child.stderr.setEncoding('utf8');
            child.stdout.on('data', (chunk: string): void => { stdout += chunk; });
            child.stderr.on('data', (chunk: string): void => { stderr += chunk; });
            child.on('error', rejectPromise);
            child.on('close', (code: number | null): void => {
                resolvePromise({ exitCode: code, stdout, stderr });
            });
        });
    }
    finally {
        rmSync(profileDir, { recursive: true, force: true });
    }
}

test.describe('Electron headless CLI mode (--version, --help, --nogui)', (): void => {

    test('--version prints package version and exits with code 0', async (): Promise<void> => {
        const result = await runElectronCli([ '--version' ]);
        expect(result.exitCode).toBe(0);
        expect(result.stdout.trim()).toBe(packageJson.version);
    });

    test('--help prints usage text and exits with code 0', async (): Promise<void> => {
        const result = await runElectronCli([ '--help', '--lang=en' ]);
        expect(result.exitCode).toBe(0);
        expect(result.stdout).toContain('Usage:');
        expect(result.stdout).toContain('--nogui');
    });

    test('--nogui --output=json verifies a valid signed session and exits with code 0', async (): Promise<void> => {
        const result = await runElectronCli([
            '--nogui',
            '--output=json',
            '--lang=en',
            fixturePath('chargeIT', 'chargeIT-Testdata-02.chargy')
        ]);
        expect(result.exitCode).toBe(0);

        const rows = JSON.parse(result.stdout.trim()) as CliJsonRow[];
        expect(rows.length).toBeGreaterThanOrEqual(1);
        expect(rows[0]?.status).toBe('ValidSignature');
    });

    test('--nogui --output=json rejects a tampered session with exit code 2', async (): Promise<void> => {
        const result = await runElectronCli([
            '--nogui',
            '--output=json',
            '--lang=en',
            fixturePath('ALFEN', 'ALFEN-Testdata-05_1_9MWh_8Intermediates_someInvalid_SAFEXMLContainer.xml')
        ]);
        expect(result.exitCode).toBe(2);

        const rows = JSON.parse(result.stdout.trim()) as CliJsonRow[];
        expect(rows.length).toBeGreaterThanOrEqual(1);
        expect(rows[0]?.status).not.toBe('ValidSignature');
    });

    test('--nogui --output=json returns exit code 3 for an unrecognized file format', async (): Promise<void> => {
        const result = await runElectronCli([
            '--nogui',
            '--output=json',
            '--lang=en',
            fixturePath('TrustAnchors', 'invalid-compact.txt')
        ]);
        expect(result.exitCode).toBe(3);
    });

});
