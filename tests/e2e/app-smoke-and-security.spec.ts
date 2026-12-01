import { readFileSync }        from 'node:fs';
import { join }                from 'node:path';
import { expect, test }        from '@playwright/test';
import {
    fixturePath,
    launchDesktopApp,
    repoRoot
} from './electronApp.js';

interface PackageJsonShape {
    readonly version: string;
    readonly dependencies: Readonly<Record<string, string>>;
}

interface SecurityProbeResult {
    readonly hasRequire:        boolean;
    readonly hasProcess:        boolean;
    readonly hasBridge:         boolean;
    readonly appEdition:        string;
    readonly hasElectronVer:    boolean;
    readonly readFileRejected:  boolean;
    readonly writeFileRejected: boolean;
    readonly jsUrlAllowed:      boolean;
    readonly fileUrlAllowed:    boolean;
    readonly httpUrlAllowed:    boolean;
}

const packageJson = JSON.parse(
    readFileSync(join(repoRoot, 'package.json'), 'utf8')
) as PackageJsonShape;

test.describe('Desktop app smoke, security boundary, i18n and accessibility', (): void => {

    test('starts cleanly, enforces contextIsolation/IPC allow-lists, and exposes About metadata', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            expect(page.url()).toMatch(/^file:\/\/\/.*\/src\/index\.html$/i);
            await expect(page.locator('[role="banner"]')).toBeVisible();
            await expect(page.locator('[role="main"]')).toBeVisible();
            await expect(page.locator('#fileInputButton')).toBeVisible();
            await expect(page.locator('#pasteButton')).toBeVisible();

            const probe = await page.evaluate(async (unapprovedPath: string): Promise<SecurityProbeResult> => {
                const win = window as unknown as Record<string, unknown>;
                const bridge = win['chargyElectron'] as {
                    getAppContext:  () => { appEdition?: string; versions?: { electron?: string } } | null;
                    readFile:       (fileName: string) => Promise<ArrayBuffer>;
                    writeTextFile:  (fileName: string, content: string) => Promise<boolean>;
                    openExternal:   (url: string) => Promise<boolean>;
                } | undefined;

                const context = bridge?.getAppContext() ?? null;

                let readFileRejected = false;
                if (bridge !== undefined) {
                    try {
                        await bridge.readFile(unapprovedPath);
                    }
                    catch {
                        readFileRejected = true;
                    }
                }

                let writeFileRejected = false;
                if (bridge !== undefined) {
                    try {
                        await bridge.writeTextFile(unapprovedPath, 'forbidden');
                    }
                    catch {
                        writeFileRejected = true;
                    }
                }

                const jsUrlAllowed   = bridge !== undefined ? await bridge.openExternal('javascript:alert(1)') : true;
                const fileUrlAllowed = bridge !== undefined ? await bridge.openExternal('file:///etc/passwd')  : true;
                const httpUrlAllowed = bridge !== undefined ? await bridge.openExternal('http://example.com')  : true;

                return {
                    hasRequire:        typeof win['require'] !== 'undefined',
                    hasProcess:        typeof win['process'] !== 'undefined',
                    hasBridge:         bridge !== undefined,
                    appEdition:        typeof context?.appEdition === 'string' ? context.appEdition : '',
                    hasElectronVer:    typeof context?.versions?.electron === 'string' && context.versions.electron.length > 0,
                    readFileRejected,
                    writeFileRejected,
                    jsUrlAllowed,
                    fileUrlAllowed,
                    httpUrlAllowed
                };
            }, fixturePath('PTBContainer', 'ptb-simple.json'));

            expect(probe.hasRequire).toBe(false);
            expect(probe.hasProcess).toBe(false);
            expect(probe.hasBridge).toBe(true);
            expect(probe.appEdition.length).toBeGreaterThan(0);
            expect(probe.hasElectronVer).toBe(true);
            expect(probe.readFileRejected).toBe(true);
            expect(probe.writeFileRejected).toBe(true);
            expect(probe.jsUrlAllowed).toBe(false);
            expect(probe.fileUrlAllowed).toBe(false);
            expect(probe.httpUrlAllowed).toBe(false);

            // Open About screen and verify library version metadata rendered from packages.
            await page.locator('#aboutButton').click();
            await expect(page.locator('#aboutScreen')).toBeVisible();
            await expect(page.locator('#appVersion')).toHaveText(packageJson.version);
            await expect(page.locator('#chargyGUI')).toHaveText(packageJson.dependencies['@open-charging-cloud/chargy-gui'] ?? '');
            await expect(page.locator('#chargyCore')).not.toHaveText('');

            // Return to initial screen via Back button.
            await page.locator('#backButton').click();
            await expect(page.locator('#aboutScreen')).toBeHidden();
            await expect(page.locator('#inputInfos')).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('switches UI language between DE and EN and handles Issue Tracker dialog accessibility', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            // Switch to English.
            await page.locator('#languageButton').click();
            await page.locator('#languageMenu button[data-language="en"]').click();
            await expect(page.locator('#settingsButton')).toHaveAttribute('aria-label', /Settings/i);

            // Switch back to German.
            await page.locator('#languageButton').click();
            await page.locator('#languageMenu button[data-language="de"]').click();
            await expect(page.locator('#settingsButton')).toHaveAttribute('aria-label', /Einstellungen/i);

            // Issue Tracker modal dialog, privacy consent gating, and Escape close.
            await page.locator('#showIssueTracker').click();
            const issueTracker = page.locator('#issueTracker');
            await expect(issueTracker).toBeVisible();
            await expect(issueTracker).toHaveAttribute('role', 'dialog');
            await expect(issueTracker).toHaveAttribute('aria-modal', 'true');
            await expect(page.locator('#sendIssueButton')).toBeDisabled();

            // Reveal GraphDefined privacy statement and accept consent.
            await page.locator('#showPrivacyStatement').click();
            await expect(page.locator('#privacyStatement')).toBeVisible();
            await expect(page.locator('#privacyStatement')).toContainText('GraphDefined GmbH');
            await expect(page.locator('#privacyStatement')).not.toContainText('LichtBlick');

            await page.locator('#privacyStatementAccepted').check();
            await expect(page.locator('#sendIssueButton')).toBeEnabled();

            // Escape closes the modal dialog.
            await page.keyboard.press('Escape');
            await expect(issueTracker).toBeHidden();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

});
