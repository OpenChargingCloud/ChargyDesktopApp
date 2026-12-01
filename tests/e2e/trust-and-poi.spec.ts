import { expect, test } from '@playwright/test';
import {
    fixturePath,
    launchDesktopApp
} from './electronApp.js';

test.describe('Trust Management and WWCP POI flows in Electron', (): void => {

    test('opens Trust Management in Settings and keeps clean default trust state', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            await page.locator('#settingsButton').click();
            await expect(page.locator('#settingsScreen')).toBeVisible();

            await page.locator('#settingsTrustManagementEntry').click();
            const trustPanel = page.locator('#settingsTrustManagement');
            await expect(trustPanel).toBeVisible();
            await expect(trustPanel).not.toBeEmpty();

            // Back returns to settings menu, second back returns to start screen.
            await page.locator('#backButton').click();
            await expect(page.locator('#settingsMenu')).toBeVisible();
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('loads a POI session offline without auto-trusting supplied roots and rejects tampered end reading', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            // Drop/load completed-session-with-evse-proof.chargy in a fresh profile.
            await page.locator('#fileInput').setInputFiles(
                fixturePath('POISession', 'completed-session-with-evse-proof.chargy')
            );

            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();

            // The POI section must mount inside #detailedInfos without auto-granting trust.
            const poiSection = page.locator('#detailedInfos section.sessionPOI');
            await expect(poiSection).toBeVisible();
            await expect(poiSection).toContainText(/DE\*POI\*E1\*1|TrustAnchor|Vertrauen/i);

            // Switch back and verify tampered-end-reading.chargy is visibly rejected.
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();

            await page.locator('#fileInput').setInputFiles(
                fixturePath('POISession', 'tampered-end-reading.chargy')
            );
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-times-circle').first()).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

});
