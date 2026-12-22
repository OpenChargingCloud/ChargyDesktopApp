import { expect, test } from '@playwright/test';
import {
    fixturePath,
    launchDesktopApp
} from './electronApp.js';

test.describe('Charging session verification flows in Electron', (): void => {

    test('loads and verifies a valid signed .chargy file via file input and opens measurement details', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            await page.locator('#fileInput').setInputFiles(
                fixturePath('chargeIT', 'chargeIT-Testdata-02.chargy')
            );

            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();
            await expect(page.locator('#detailedInfos')).toBeVisible();

            // Click the first clickable measurement row to inspect cryptographic signature details.
            const firstMeasurementRow = page.locator('#detailedInfos .measurementValue[role="button"]').first();
            await expect(firstMeasurementRow).toBeVisible();
            await firstMeasurementRow.click();

            const detailsOverlay = page.locator('#measurementsDetails');
            await expect(detailsOverlay).toBeVisible();
            await expect(detailsOverlay).toHaveAttribute('role', 'dialog');
            await expect(page.locator('#measurementsDetails #publicKey .value')).not.toHaveText('');

            // Escape closes the measurement details overlay cleanly.
            await page.keyboard.press('Escape');
            await expect(detailsOverlay).toBeHidden();

            // Navigate back to the start screen with a single Back click.
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('verifies valid SAFE XML container, charts/warnings, and flags invalid signatures', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            // Clean valid SAFE XML container.
            await page.locator('#fileInput').setInputFiles(
                fixturePath('ALFEN', 'ALFEN-Testdata-03_SAFEXMLContainer.xml')
            );
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();

            // Multi-intermediate SAFE XML container with energy chart views and validation warning.
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();

            await page.locator('#fileInput').setInputFiles(
                fixturePath('ALFEN', 'ALFEN-Testdata-05_1_9MWh_8Intermediates_SAFEXMLContainer.xml')
            );
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#detailedInfos button.viewLink')).toHaveCount(3);
            await page.locator('#detailedInfos button.viewLink').nth(1).click();
            await expect(page.locator('#detailedInfos .chargingProgressChart canvas')).toBeVisible();

            // Tampered-signature counterpart must visibly flag invalid signatures.
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();

            await page.locator('#fileInput').setInputFiles(
                fixturePath('ALFEN', 'ALFEN-Testdata-05_1_9MWh_8Intermediates_someInvalid_SAFEXMLContainer.xml')
            );
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-times-circle').first()).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('extracts and verifies embedded SAFE XML from a PDF/A-3 invoice via pdfjs-dist worker', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            await page.locator('#fileInput').setInputFiles(
                fixturePath('SAFE', 'SAFE-Testdata-02_withXMLNamespace.pdf')
            );

            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();
            await expect(page.locator('#detailedInfos')).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('decodes and verifies QR-code PNG and SVG images in the Electron renderer', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            // PNG QR code.
            await page.locator('#fileInput').setInputFiles(
                fixturePath('ALFEN', 'ALFEN-Testdata-03_SAFEXMLContainer_asQRCode.png')
            );
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();

            // SVG QR code (exercises DOMParser image/svg+xml normalization + canvas decode).
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();

            await page.locator('#fileInput').setInputFiles(
                fixturePath('ALFEN', 'ALFEN-Testdata-03_SAFEXMLContainer_asQRCode.svg')
            );
            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('opens and verifies a charging session passed as CLI file argument', async (): Promise<void> => {
        const desktop = await launchDesktopApp({
            appArgs: [ fixturePath('chargeIT', 'chargeIT-Testdata-02.chargy') ]
        });
        try {
            const { page, pageErrors } = desktop;

            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('shows vehicle data and calibration certificates next to a valid signature', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            await page.locator('#fileInput').setInputFiles([
                fixturePath('DCC', 'dc-overbilling-60kwh', 'session.json'),
                fixturePath('DCC', 'dc-overbilling-60kwh', 'station-meter-dcc.xml'),
                fixturePath('DCC', 'dc-overbilling-60kwh', 'ev-inlet-meter-dcc.xml')
            ]);

            await expect(page.locator('#chargingSessionScreen')).toBeVisible();
            await expect(page.locator('#chargingSessionScreen .evSessionSummaryBadge').first()).toHaveAttribute('data-state', 'warning');

            const panel = page.locator('#detailedInfos .evSessionPanel');
            await expect(panel).toHaveCount(1);
            await expect(panel).toHaveAttribute('data-state', 'warning');
            await expect(panel.locator('.dccMeterCard')).toHaveCount(2);
            await expect(panel.locator('.dccMeterCard[data-trusted="true"]')).toHaveCount(0);
            await expect(panel.locator('.dccFindings [data-code="DCC_NO_TRUST_ANCHORS"]').first()).toBeVisible();

            // Wide tables scroll inside the panel instead of widening the details.
            expect(await page.locator('#detailedInfos').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);

            // The readings of the station are still there, below the panel.
            await expect(page.locator('#detailedInfos .measurementValue').first()).toBeVisible();

            // A session without vehicle data shows no trace of the panel.
            await page.locator('#backButton').click();
            await expect(page.locator('#inputInfos')).toBeVisible();
            await page.locator('#fileInput').setInputFiles(fixturePath('chargeIT', 'chargeIT-Testdata-02.chargy'));
            await expect(page.locator('#chargingSessionScreen .fa-check-circle').first()).toBeVisible();
            await expect(page.locator('.evSessionPanel, .evSessionSummaryBadge')).toHaveCount(0);

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

    test('shows a visible error alert for invalid or unrecognized files without crashing', async (): Promise<void> => {
        const desktop = await launchDesktopApp();
        try {
            const { page, pageErrors } = desktop;

            await page.locator('#fileInput').setInputFiles(
                fixturePath('TrustAnchors', 'invalid-compact.txt')
            );

            await expect(page.locator('#loadingErrors')).toBeVisible();
            await expect(page.locator('#errorText')).not.toBeEmpty();

            expect(pageErrors).toEqual([]);
        }
        finally {
            await desktop.close();
        }
    });

});
