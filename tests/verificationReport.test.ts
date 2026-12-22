import { readFileSync } from 'node:fs';
import { DOMParser } from '@oozcitak/dom';
import { describe, expect, test } from 'vitest';
import { Chargy, normalizeApplicationIdentity } from '@open-charging-cloud/chargy-gui';
import type { IApplicationIdentityInput, ReviewExport, VerificationReview } from '@open-charging-cloud/chargy-gui';
import corePackage from '@open-charging-cloud/chargy-gui/core/package.json';
import coreI18N from '@open-charging-cloud/chargy-gui/i18n.json';
import desktopI18N from '../src/i18n.json';
import { applicationIdentityInput, normalizeCommit } from '../src/ts/applicationIdentity';
import {
    captureReportInputs,
    createVerificationReport,
    openVerificationReport,
    renderVerificationReport,
    selectVerificationReport,
    type VerificationReportOrigin
} from '../src/ts/verificationReport';
import { createTestChargy } from './chargyTestRuntime';

const chargy   = createTestChargy(Chargy, { i18n: { ...coreI18N, ...desktopI18N }, uiLanguages: [ 'de' ] });
const fixture  = (name: string): Uint8Array =>
    new Uint8Array(readFileSync(new URL('./fixtures/VerificationReportFlow/' + name, import.meta.url)));
const record   = { name: 'record.chargy', data: fixture('record.chargy') };

const identity = (commit: string | null = null): IApplicationIdentityInput => applicationIdentityInput({
    version:     '1.6.0',
    commit,
    guiVersion:  '0.9.0',
    versions:    { electron: '45.7.0', chrome: '150.0.0.0', node: '24.23.0' },
    platform:    'win32',
    artifacts:   [ { path: 'main.cjs', bytes: 4, sha256: 'a'.repeat(64), sha512: 'b'.repeat(128) } ]
});

function render(review: VerificationReview, origin: VerificationReportOrigin, exported: ReviewExport[] = []): HTMLElement {
    return renderVerificationReport(review, new DOMParser().parseFromString('<div/>', 'text/xml'), {
        language:         'de',
        localize:         key => chargy.GetLocalizedMessage(key),
        origin,
        validationRules:  () => chargy.validationRules,
        onExport:         file => { exported.push(file); }
    });
}

describe('selectVerificationReport', () => {

    test('opens exactly one report, and only alone', () => {
        expect(selectVerificationReport([])).toEqual({ outcome: 'none' });
        expect(selectVerificationReport([ { name: 'a.chargy' }, { name: 'vep.xml' } ])).toEqual({ outcome: 'none' });
        expect(selectVerificationReport([ { name: 'C:\\reports\\A.VEPL' } ])).toEqual({ outcome: 'report', file: { name: 'C:\\reports\\A.VEPL' } });
        expect(selectVerificationReport([ { name: 'a.vep' }, { name: 'a.chargy' } ])).toEqual({ outcome: 'ambiguous' });
        expect(selectVerificationReport([ { name: 'a.vep' }, { name: 'b.vepl' } ])).toEqual({ outcome: 'ambiguous' });
    });

});

describe('applicationIdentity', () => {

    test('accepts only a full commit hash', () => {
        expect(normalizeCommit('A'.repeat(40))).toBe('a'.repeat(40));
        expect(normalizeCommit(' ' + '1'.repeat(64) + '\n')).toBe('1'.repeat(64));
        for (const raw of [ null, '', 'abc1234', 'v1.6.0', 'a'.repeat(41), 'z'.repeat(40) ])
            expect(normalizeCommit(raw)).toBeNull();
    });

    test('is accepted by Core, which adds its own version', () => {
        const normalized = normalizeApplicationIdentity(identity('c'.repeat(40)), corePackage.version);
        expect(normalized.application).toEqual({ name: 'ChargyDesktopApp', version: '1.6.0', commit: 'c'.repeat(40) });
        expect(normalized.components).toEqual([
            { name: '@open-charging-cloud/chargy-core', version: corePackage.version },
            { name: '@open-charging-cloud/chargy-gui',  version: '0.9.0' }
        ]);
        expect(normalized.runtime).toEqual({ kind: 'electron', description: 'Electron 45.7.0, Chromium 150.0.0.0, Node.js 24.23.0, win32' });
        expect(normalized.origin).toBeNull();
        expect(normalized.artifacts).toHaveLength(1);
    });

});

describe('captureReportInputs', () => {

    test('keeps a copy that later changes do not reach', () => {
        const data     = Uint8Array.from([ 1, 2, 3 ]);
        const captured = captureReportInputs([ { name: 'C:\\records\\a.chargy', data } ]);
        data[0] = 9;
        expect(captured).toEqual([ { name: 'a.chargy', type: undefined, data: Uint8Array.from([ 1, 2, 3 ]) } ]);
    });

    test('offers no report where the original bytes are missing', () => {
        expect(captureReportInputs([])).toBeNull();
        expect(captureReportInputs([ { name: 'a.chargy' } ])).toBeNull();
        expect(captureReportInputs([ record, { name: 'b.chargy', error: 'unreadable' } ])).toBeNull();
        expect(captureReportInputs([ { ...record, info: 'Text extracted from SVG QR code image' } ])).toBeNull();
    });

});

describe('verification reports', () => {

    test('creates an unsigned report that opens again with the same findings', async () => {

        const created  = await createVerificationReport([ record ], identity(), chargy.validationRules, new Date('2026-11-02T10:00:00Z'));
        const exported = created.exportFile('vep');
        const opened   = openVerificationReport(exported.data);
        const replay   = await opened.replay({ trust: { allowUnsigned: true }, verification: { validationRules: chargy.validationRules } });

        expect(opened.application?.application.name).toBe('ChargyDesktopApp');
        expect(opened.report.sessions).toHaveLength(1);
        expect(opened.report).toEqual(created.report);
        expect(replay.findingsMatch).toBe(true);

    });

    test('says that a report created here is signed by nobody, and only then', () => {

        const review  = openVerificationReport(fixture('step1-export.vep'));
        const created = render(review, 'created');
        const opened  = render(review, 'opened');

        expect(created.getElementsByClassName('verificationReportNote')[0]?.textContent).toContain('von niemandem signiert');
        expect(opened .getElementsByClassName('verificationReportNote')).toHaveLength(0);
        expect(opened .getElementsByClassName('verificationReview')).toHaveLength(1);
        expect(opened.textContent).toContain('ChargyWebApp');

    });

    test('lists the signatures of a chain as claims that were not checked', () => {

        const signatures = (name: string): Element[] =>
            Array.from(render(openVerificationReport(fixture(name)), 'opened').getElementsByTagName('li'))
                 .filter(item => item.hasAttribute('data-signature'));

        expect(signatures('step2-endorsed.vepl').map(item => item.getAttribute('data-signature'))).toEqual([ 'unchecked' ]);
        expect(signatures('step2-refused.vepl') .map(item => item.getAttribute('data-findings'))) .toEqual([ 'differ' ]);

    });

    test('does not open a changed report', () => {
        expect(() => openVerificationReport(fixture('step1-tampered.vep'))).toThrow('VEP input differs from report');
        expect(() => openVerificationReport(new Uint8Array())).toThrow();
    });

});
