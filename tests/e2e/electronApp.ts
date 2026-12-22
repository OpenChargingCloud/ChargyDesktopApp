import { mkdtempSync, rmSync }     from 'node:fs';
import { tmpdir }                  from 'node:os';
import { join, resolve }           from 'node:path';
import { fileURLToPath }           from 'node:url';
import { _electron as electron }   from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';

export const repoRoot: string = resolve(fileURLToPath(new URL('../..', import.meta.url)));

export function fixturePath(...segments: string[]): string {
    return resolve(repoRoot, 'tests', 'fixtures', ...segments);
}

export interface LaunchedDesktopApp {
    readonly app:             ElectronApplication;
    readonly page:            Page;
    readonly profileDir:      string;
    readonly pageErrors:      string[];
    readonly blockedRequests: string[];
    close:                    () => Promise<void>;
}

export interface LaunchOptions {
    readonly appArgs?:              readonly string[];
    readonly allowExternalNetwork?: boolean;
}

export async function launchDesktopApp(options: LaunchOptions = {}): Promise<LaunchedDesktopApp> {
    const profileDir = mkdtempSync(join(tmpdir(), 'chargy-desktop-e2e-'));
    const electronFlags: string[] = [
        '--no-sandbox',
        '--disable-gpu-sandbox',
        '--disable-dev-shm-usage'
    ];
    const appArgs = options.appArgs ?? [];

    const app = await electron.launch({
        args: [
            ...electronFlags,
            repoRoot,
            `--user-data-dir=${profileDir}`,
            ...appArgs
        ],
        cwd: repoRoot,
        // The tests expect German texts. LANG only reaches Chromium on Linux; on Windows and
        // macOS it would use the language of the system, which is English in CI.
        locale: 'de-DE',
        env: {
            ...process.env,
            LANG: 'de_DE.UTF-8'
        },
        timeout: 30_000
    });

    const page = await app.firstWindow();
    const pageErrors: string[] = [];
    const blockedRequests: string[] = [];

    page.on('pageerror', (error: Error): void => {
        pageErrors.push(error.stack ?? error.message);
    });

    // Keep E2E tests fast, offline and deterministic: abort outbound HTTP(S)
    // requests (Mapbox map tiles, GitHub version checks, etc.) unless a test
    // explicitly opts in, and record any attempted URLs for privacy assertions.
    if (options.allowExternalNetwork !== true) {
        await page.route(/^https?:\/\//i, async (route): Promise<void> => {
            blockedRequests.push(route.request().url());
            await route.abort('blockedbyclient');
        });
    }

    await page.waitForLoadState('domcontentloaded');
    await page.locator('#headline').waitFor({ state: 'visible', timeout: 20_000 });

    const close = async (): Promise<void> => {
        try {
            await app.close();
        }
        finally {
            rmSync(profileDir, { recursive: true, force: true });
        }
    };

    return {
        app,
        page,
        profileDir,
        pageErrors,
        blockedRequests,
        close
    };
}
