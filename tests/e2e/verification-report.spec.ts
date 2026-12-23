import { mkdtempSync, readFileSync, rmSync }  from 'node:fs';
import { tmpdir }                             from 'node:os';
import { join }                               from 'node:path';
import { expect, test }                       from '@playwright/test';
import type { ElectronApplication }           from '@playwright/test';
import { fixturePath, launchDesktopApp }      from './electronApp.js';

const report = (name: string): string => fixturePath('VerificationReportFlow', name);

/** Answers the native save dialog, which no test can click. Undefined cancels it. */
async function answerSaveDialog(app: ElectronApplication, filePath?: string): Promise<void> {
    await app.evaluate(({ dialog }, target) => {
        dialog.showSaveDialog = async (): Promise<Electron.SaveDialogReturnValue> =>
            Promise.resolve({ canceled: target === undefined, filePath: target ?? '' });
    }, filePath);
}

test.describe('Verification reports in Electron', (): void => {

    test('creates a report of the loaded record, saves it and opens it again', async (): Promise<void> => {
        const desktop   = await launchDesktopApp();
        const directory = mkdtempSync(join(tmpdir(), 'chargy-report-'));
        try {
            const { app, page, pageErrors } = desktop;
            const screen = page.locator('#verificationReportScreen');
            const saved  = join(directory, 'my report.vep');

            await page.locator('#fileInput').setInputFiles(report('record.chargy'));
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await page.locator('#verificationReportButton').click();

            await expect(screen.locator('.verificationReportNote')).toContainText('von niemandem signiert');
            await expect(screen).toContainText('ChargyDesktopApp');
            await expect(page.locator('#chargingSessionScreen')).toBeHidden();
            await expect(page.locator('#exportButtonDiv')).toBeHidden();

            // A cancelled dialog writes nothing and is no error.
            await answerSaveDialog(app);
            await screen.locator('button[data-action="vep"]').click();
            await expect(screen.locator('p[role="status"]')).toHaveText('Nicht gespeichert.');
            await answerSaveDialog(app, saved);
            await screen.locator('button[data-action="vep"]').click();
            await expect.poll(() => { try { return readFileSync(saved).subarray(0, 2).toString(); } catch { return ''; } }).toBe('PK');

            await expect(screen.locator('p[role="status"]')).toHaveText('verification.vep');

            // However long the report is, the way back is in view.
            await expect(page.locator('#backButton')).toBeInViewport({ ratio: 1 });
            await page.locator('#backButton').click();
            await expect(screen).toBeHidden();
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#inputInfos')).toBeHidden();
            await page.locator('#backButton').click();
            await expect(page.locator('#chargingSessionScreen')).toBeHidden();
            await expect(page.locator('#inputInfos')).toBeVisible();

            // An opened report was not created from a record on the screen before it.
            await page.locator('#fileInput').setInputFiles(saved);
            await expect(screen).toContainText('ChargyDesktopApp');
            await expect(screen.locator('.verificationReportNote')).toHaveCount(0);
            await page.locator('#backButton').click();
            await expect(screen).toBeHidden();
            await expect(page.locator('#inputInfos')).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
            rmSync(directory, { recursive: true, force: true });
        }
    });

    test('returns from a created report to the record as it was left', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;
            const screen   = page.locator('#verificationReportScreen');
            const sessions = page.locator('#chargingSessions .chargingSession');

            await page.locator('#fileInput').setInputFiles([
                report('record.chargy'),
                fixturePath('chargeIT', 'chargeIT-Testdata-02.chargy')
            ]);
            await expect(sessions).toHaveCount(2);
            await sessions.nth(1).click();
            await expect(sessions.nth(1)).toHaveClass(/activated/);
            const details = await page.locator('#detailedInfos').innerText();

            // Twice, since the way back must not use up what the next report is made of.
            for (const language of [ 'en', 'de' ]) {
                await page.locator('#verificationReportButton').click();
                await expect(screen).toContainText('ChargyDesktopApp');
                await page.locator('#languageButton').click();
                await page.locator(`#languageMenu button[data-language="${language}"]`).click();
                await expect(screen).toBeVisible();

                await page.locator('#backButton').click();
                await expect(screen).toBeHidden();
                await expect(sessions).toHaveCount(2);
                await expect(sessions.nth(0)).not.toHaveClass(/activated/);
                await expect(sessions.nth(1)).toHaveClass(/activated/);
                await expect(page.locator('#exportButton')).toBeVisible();
            }
            expect(await page.locator('#detailedInfos').innerText()).toBe(details);

            // Another record replaces the report, and with it the way back to the old one.
            await page.locator('#verificationReportButton').click();
            await expect(screen).toBeVisible();
            await page.locator('#fileInput').setInputFiles(report('record.chargy'));
            await expect(sessions).toHaveCount(1);
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('shows a report of a service, follows the language and gives way to other screens', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;
            const screen = page.locator('#verificationReportScreen');

            await page.locator('#fileInput').setInputFiles(report('step2-refused.vepl'));
            await expect(screen.locator('li[data-findings="differ"]')).toBeVisible();

            const german = await screen.innerText();
            await page.locator('#languageButton').click();
            await page.locator('#languageMenu button[data-language="en"]').click();
            await expect(screen.locator('li[data-findings="differ"]')).toBeVisible();
            expect(await screen.innerText()).not.toBe(german);

            await page.locator('#aboutButton').click();
            await expect(page.locator('#aboutScreen')).toBeVisible();
            await expect(screen).toBeHidden();

            await page.locator('#fileInput').setInputFiles(report('step2-endorsed.vepl'));
            await expect(screen.locator('li[data-signature="unchecked"]')).toBeVisible();
            await expect(page.locator('#aboutScreen')).toBeHidden();

            // The next record replaces the report, not only covers it.
            await page.locator('#fileInput').setInputFiles(report('record.chargy'));
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(screen).toBeHidden();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('explains why a damaged report or a mixed selection is not opened', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            await page.locator('#fileInput').setInputFiles(report('step1-tampered.vep'));
            await expect(page.locator('#errorText')).toContainText('konnte nicht gelesen werden');
            await expect(page.locator('#errorText')).toContainText('VEP input differs from report');

            await page.locator('#fileInput').setInputFiles([ report('step1-export.vep'), report('record.chargy') ]);
            await expect(page.locator('#errorText')).toContainText('wird allein geöffnet');
            await expect(page.locator('#verificationReportScreen')).toBeHidden();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

});
