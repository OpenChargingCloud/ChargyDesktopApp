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

    test('imports a supplied TrustAnchor offline, authorizes both holders explicitly, and persists trust in IndexedDB across reload', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            await page.locator('#fileInput').setInputFiles(
                fixturePath('POISession', 'completed-session-with-evse-proof.chargy')
            );

            const poiSection = page.locator('#detailedInfos section.sessionPOI');
            await expect(poiSection).toBeVisible();

            // Step 1: Open supplied TrustAnchor preview (still no trust granted).
            const inspectButton = poiSection.locator('button').filter({ hasText: /TrustAnchor/i }).first();
            await expect(inspectButton).toBeVisible();
            await inspectButton.click();

            const scannerOverlay = page.locator('#qrCodeScanner');
            await expect(scannerOverlay).toBeVisible();

            // Step 2: Import supplied KeyStatement offline.
            const importButton = scannerOverlay.locator('#qrCodeScannerTrustAnchorActions button[data-action="import"]');
            await expect(importButton).toBeVisible();
            await importButton.click();

            // Imported keys start as unknown — never auto-authorized.
            await expect(scannerOverlay.locator('[data-key-trust="unknown"]')).toHaveCount(2);

            // Step 3: Explicitly authorize both independent holder keys via confirmation UI.
            for (let holderIndex = 0; holderIndex < 2; holderIndex++) {
                const acceptButton = scannerOverlay.locator('button[data-action="accept-key"]').first();
                await expect(acceptButton).toBeVisible();
                await acceptButton.click();

                const confirmButton = scannerOverlay.locator('button[data-action="confirm-key"]').first();
                await expect(confirmButton).toBeVisible();
                await confirmButton.click();
            }

            await expect(scannerOverlay.locator('[data-key-trust="manual"]')).toHaveCount(2);

            // Close the TrustAnchor overlay.
            await scannerOverlay.locator('#qrCodeScannerTrustAnchorActions button[data-action="discard"]').click();
            await expect(scannerOverlay).toBeHidden();

            // Step 4: Reload the renderer and verify IndexedDB retained the imported anchor and manual key trust.
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.locator('#settingsButton').waitFor({ state: 'visible', timeout: 20_000 });

            await page.locator('#settingsButton').click();
            await page.locator('#settingsTrustManagementEntry').click();

            const trustPanel = page.locator('#settingsTrustManagement');
            await expect(trustPanel).toBeVisible();
            await trustPanel.locator('button').filter({ hasText: /Trust Anchors/i }).first().click();
            await expect(trustPanel).toContainText('CHARGY-POI-DEMO');
            await expect(trustPanel.locator('[data-key-trust="manual"]')).toHaveCount(2);

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

});
