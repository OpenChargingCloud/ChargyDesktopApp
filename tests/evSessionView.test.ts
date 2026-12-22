import { readFileSync } from 'node:fs';
import { DOMParser } from '@oozcitak/dom';
import { describe, expect, test } from 'vitest';
import { Chargy } from '@open-charging-cloud/chargy-gui';
import type { ChargeTransparencyRecord as chargeTransparencyRecord } from '@open-charging-cloud/chargy-gui';
import i18n from '@open-charging-cloud/chargy-gui/i18n.json';
import { appendEVSessionPanel, appendEVSessionSummary } from '../src/ts/evSessionView';
import { createTestChargy } from './chargyTestRuntime';

// ChargyCore checks vehicle measurements and calibration certificates while it
// verifies a record. These tests make sure that the app also shows the result:
// for a long time it was calculated and then silently dropped.

type Session = chargeTransparencyRecord.IChargingSession;

const chargy  = createTestChargy(Chargy, { i18n, uiLanguages: [ 'de' ] });
const options = { localize: (key: string): string => chargy.GetLocalizedMessage(key), language: 'de' };

const read    = (path: string): string => readFileSync(new URL('./fixtures/' + path, import.meta.url), 'utf8');
const dcc     = (name: string): string => read('DCC/dc-overbilling-60kwh/' + name);

async function verify(files: Record<string, string>): Promise<Session> {
    const result  = await chargy.DetectAndConvertContentFormat(
        Object.entries(files).map(([ name, text ]) => ({ name, data: new TextEncoder().encode(text) }))
    ) as chargeTransparencyRecord.IChargeTransparencyRecord;
    const session = result.chargingSessions?.[0];
    if (session === undefined)
        throw new Error('No charging session: ' + JSON.stringify(result));
    return session;
}

function render(session: Session): { root: HTMLElement; summary: HTMLElement | null; panel: HTMLElement | null } {
    const doc  = new DOMParser().parseFromString('<div/>', 'text/xml');
    const root = doc.createElement('div');
    return {
        root,
        summary:  appendEVSessionSummary(root, session, options),
        panel:    appendEVSessionPanel  (root, session, options)
    };
}

const certificates = (panel: HTMLElement | null): Element[] =>
    Array.from(panel?.getElementsByClassName('dccMeterCard') ?? []);

describe('Vehicle data and calibration certificates of a charging session', () => {

    test('shows both certificates as intact but not backed by a trusted laboratory', async () => {

        const session = await verify({
            'session.json':           dcc('session.json'),
            'station-meter-dcc.xml':  dcc('station-meter-dcc.xml'),
            'ev-inlet-meter-dcc.xml': dcc('ev-inlet-meter-dcc.xml')
        });
        const { summary, panel } = render(session);

        // The meter signature is valid, and still there is something to say.
        expect(session.verificationResult?.status).toBe('ValidSignature');
        expect(summary?.getElementsByClassName('evSessionSummaryBadge')[0]?.getAttribute('data-state')).toBe('warning');
        expect(panel?.getAttribute('data-state')).toBe('warning');

        const cards = certificates(panel);
        expect(cards).toHaveLength(2);
        expect(new Set(cards.map(card => card.getAttribute('data-role')))).toEqual(new Set([ 'station', 'vehicle' ]));
        for (const card of cards) {
            expect(card.getAttribute('data-trusted')).toBe('false');
            expect(card.getAttribute('data-content-basis')).toBe('unauthenticated');
        }

        // The finding is explained by Core's dictionary, not only named by its code.
        expect(chargy.GetLocalizedMessage('DCC_NO_TRUST_ANCHORS')).not.toBe('DCC_NO_TRUST_ANCHORS');
        expect(panel?.textContent).toContain(chargy.GetLocalizedMessage('DCC_NO_TRUST_ANCHORS'));
        expect(panel?.textContent).toContain('Digitale Kalibrierscheine');

    });

    test('flags a certificate that is not the one the charging record names', async () => {

        const { panel } = render(await verify({
            'session.json':           dcc('session.json'),
            'station-meter-dcc.xml':  dcc('station-meter-dcc.xml').replace('</', ' </'),
            'ev-inlet-meter-dcc.xml': dcc('ev-inlet-meter-dcc.xml')
        }));

        expect(panel?.getAttribute('data-state')).toBe('invalid');
        expect(panel?.textContent).toContain('DCC_HASH_MISMATCH');

    });

    test('leaves sessions without vehicle data as they were', async () => {

        const { root, summary, panel } = render(await verify({ 'x.chargy': read('chargeIT/chargeIT-Testdata-02.chargy') }));

        expect(summary).toBeNull();
        expect(panel).toBeNull();
        expect(root.childNodes.length).toBe(0);

    });

    test('never shows a result the loaded file brought along', async () => {

        const forged = { status: 'valid', electricVehicleId: 'FORGED', clockComparisonResults: [], evMeasurementResults: [], findings: [] };
        const inject = (text: string): string => {
            const record = JSON.parse(text) as { chargingSessions: Record<string, unknown>[] };
            for (const session of record.chargingSessions)
                session['evVerificationResult'] = forged;
            return JSON.stringify(record);
        };

        const withEVData = await verify({ 'session.json': inject(dcc('session.json')) });
        expect(withEVData.evVerificationResult?.status).toBe('warning');
        expect(withEVData.evVerificationResult?.electricVehicleId).not.toBe('FORGED');

    });

});
