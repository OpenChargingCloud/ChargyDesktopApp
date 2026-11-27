import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, test } from 'vitest';
import { DOMParser } from '@oozcitak/dom';
import { formatLocalizedDuration } from '../src/ts/i18nFormatting';
import { makeKeyboardActivatable } from '../src/ts/domHelpers';

const require   = createRequire(import.meta.url);
const desktopI18N = require('../src/i18n.json') as Record<string, { de?: string; en?: string }>;
const coreI18N    = require('@open-charging-cloud/chargy-core/i18n.json') as Record<string, { de?: string; en?: string }>;
const mergedI18N: Record<string, { de?: string; en?: string }> = { ...coreI18N, ...desktopI18N };

function localize(language: 'de' | 'en'): (key: string) => string {
    return (key: string): string => mergedI18N[key]?.[language] ?? key;
}

describe('Localized duration formatting', () => {

    test('formats durations cleanly in German and English', () => {
        const de = localize('de');
        const en = localize('en');

        expect(formatLocalizedDuration(0, de)).toBe('');
        expect(formatLocalizedDuration(999, en)).toBe('');
        expect(formatLocalizedDuration(-5000, en)).toBe('');

        expect(formatLocalizedDuration(45_000, de)).toBe('45 Sekunden');
        expect(formatLocalizedDuration(45_000, en)).toBe('45 seconds');
        expect(formatLocalizedDuration(45_000, en, true)).toBe('45 s');

        expect(formatLocalizedDuration((5 * 60 + 12) * 1000, de)).toBe('5 Minuten 12 Sekunden');
        expect(formatLocalizedDuration((5 * 60 + 12) * 1000, en)).toBe('5 minutes 12 seconds');
        expect(formatLocalizedDuration((5 * 60 + 12) * 1000, de, true)).toBe('5 Min. 12 Sek.');

        expect(formatLocalizedDuration((2 * 3600 + 3 * 60 + 4) * 1000, de)).toBe('2 Std. 3 Min. 4 Sek.');
        expect(formatLocalizedDuration((2 * 3600 + 3 * 60 + 4) * 1000, en)).toBe('2 h 3 min 4 s');

        expect(formatLocalizedDuration((86400 + 3600 + 60 + 1) * 1000, de)).toBe('1 Tag 1 Std. 1 Min. 1 Sek.');
        expect(formatLocalizedDuration((86400 + 3600 + 60 + 1) * 1000, en)).toBe('1 day 1 h 1 min 1 s');

        expect(formatLocalizedDuration((3 * 86400 + 4 * 3600 + 5 * 60 + 6) * 1000, de)).toBe('3 Tage 4 Std. 5 Min. 6 Sek.');
        expect(formatLocalizedDuration((3 * 86400 + 4 * 3600 + 5 * 60 + 6) * 1000, en)).toBe('3 days 4 h 5 min 6 s');
    });

});

describe('Keyboard activation helper', () => {

    test('sets button role and tabIndex and invokes callback on Enter and Space', () => {
        const doc = new DOMParser().parseFromString('<html xmlns="http://www.w3.org/1999/xhtml"><body/></html>', 'application/xml');
        const card = doc.createElement('div');
        let count = 0;

        makeKeyboardActivatable(card, () => { count++; });

        expect(card.tabIndex).toBe(0);
        expect(card.getAttribute('role')).toBe('button');

        const EventCtor = doc.createEvent('Event').constructor as typeof Event;
        const dispatchKey = (key: string): boolean => {
            const event = new EventCtor('keydown', { bubbles: true, cancelable: true });
            Object.defineProperty(event, 'key', { value: key });
            card.dispatchEvent(event);
            return event.defaultPrevented;
        };

        expect(dispatchKey('Enter')).toBe(true);
        expect(count).toBe(1);

        expect(dispatchKey(' ')).toBe(true);
        expect(count).toBe(2);

        expect(dispatchKey('Escape')).toBe(false);
        expect(count).toBe(2);
    });

});

describe('index.html accessibility and i18n invariants', () => {

    const html = fs.readFileSync(path.resolve('src/index.html'), 'utf8');

    test('contains no duplicate HTML id attributes', () => {
        const counts = new Map<string, number>();
        for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
            const id = match[1];
            if (id !== undefined)
                counts.set(id, (counts.get(id) ?? 0) + 1);
        }
        const duplicates = Array.from(counts.entries()).filter(([, count]) => count > 1);
        expect(duplicates).toEqual([]);
    });

    test('contains no invalid href attributes on button elements', () => {
        expect(html).not.toMatch(/<button\b[^>]*\bhref=/i);
    });

    test('every data-i18n-* key in index.html resolves to both DE and EN translations', () => {
        const missing: string[] = [];
        const pattern = /data-i18n(?:-(?:title|aria-label|placeholder))?-key="([^"]+)"/g;
        for (const match of html.matchAll(pattern)) {
            const key = match[1];
            if (key === undefined)
                continue;
            const entry = mergedI18N[key];
            if (entry === undefined || typeof entry.de !== 'string' || typeof entry.en !== 'string')
                missing.push(key);
        }
        expect(missing).toEqual([]);
    });

    test('every overlay declares role="dialog" and aria-modal="true"', () => {
        const overlays = Array.from(html.matchAll(/<div\b[^>]*\bclass="overlay"[^>]*>/g)).map(match => match[0]);
        expect(overlays.length).toBeGreaterThanOrEqual(7);
        for (const tag of overlays) {
            expect(tag).toContain('role="dialog"');
            expect(tag).toContain('aria-modal="true"');
            expect(tag).toMatch(/aria-labelledby="[^"]+"/);
        }
    });

});
