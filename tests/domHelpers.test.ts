import { describe, expect, test } from 'vitest';
import { DOMParser } from '@oozcitak/dom';
import {
    appendRelevanceSpan,
    clearElement,
    createDiv,
    createKeyValueDiv,
    setIcon,
    setIconAndText,
    setLocalizedContent,
    setSpanText,
    setTwoLineText
} from '../src/ts/domHelpers';

function createTestDocument(): Document {
    return new DOMParser().parseFromString('<html xmlns="http://www.w3.org/1999/xhtml"><body/></html>', 'application/xml');
}

describe('Safe DOM helpers', () => {

    test('createDiv and createKeyValueDiv treat HTML-like input strictly as text', () => {
        const doc      = createTestDocument();
        const root     = doc.createElement('div');
        const payload  = '<img src="https://evil.example/x" onerror="alert(1)"><style>body{display:none}</style>';

        const plainDiv = createDiv(root, 'item', payload);
        expect(plainDiv.className).toBe('item');
        expect(plainDiv.children.length).toBe(0);
        expect(plainDiv.textContent).toBe(payload);

        const kvDiv = createKeyValueDiv(root, 'station', 'Label', payload);
        expect(kvDiv.className).toBe('station');
        expect(kvDiv.children.length).toBe(2);
        expect(kvDiv.children[0]?.className).toBe('stationId');
        expect(kvDiv.children[0]?.textContent).toBe('Label');
        expect(kvDiv.children[1]?.className).toBe('stationValue');
        expect(kvDiv.children[1]?.children.length).toBe(0);
        expect(kvDiv.children[1]?.textContent).toBe(payload);
    });

    test('setIcon, setIconAndText, setSpanText, and clearElement build safe DOM nodes', () => {
        const doc      = createTestDocument();
        const host     = doc.createElement('div');
        const payload  = '<b>Valid</b><img src="https://evil.example/pixel">';

        setIcon(host, 'fas fa-expand');
        expect(host.children.length).toBe(1);
        expect(host.children[0]?.tagName.toLowerCase()).toBe('i');
        expect(host.children[0]?.className).toBe('fas fa-expand');

        setIconAndText(host, 'fas fa-times-circle', payload);
        expect(host.children.length).toBe(1);
        expect(host.children[0]?.tagName.toLowerCase()).toBe('i');
        expect(host.textContent).toBe(' ' + payload);

        setIconAndText(host, 'fas fa-globe', payload, '');
        expect(host.children.length).toBe(1);
        expect(host.textContent).toBe(payload);

        setSpanText(host, 'error', payload);
        expect(host.children.length).toBe(1);
        expect(host.children[0]?.tagName.toLowerCase()).toBe('span');
        expect(host.children[0]?.className).toBe('error');
        expect(host.children[0]?.children.length).toBe(0);
        expect(host.children[0]?.textContent).toBe(payload);

        clearElement(host);
        expect(host.childNodes.length).toBe(0);
    });

    test('setTwoLineText and appendRelevanceSpan escape untrusted strings', () => {
        const doc     = createTestDocument();
        const host    = doc.createElement('div');
        const evilOne = '<div class="valid">Fake</div>';
        const evilTwo = '<script>evil()</script>';

        setTwoLineText(host, evilOne, evilTwo);
        expect(host.children.length).toBe(1);
        expect(host.children[0]?.tagName.toLowerCase()).toBe('br');
        expect(host.textContent).toBe(evilOne + evilTwo);

        setTwoLineText(host, null, evilTwo);
        expect(host.children.length).toBe(0);
        expect(host.textContent).toBe(evilTwo);

        appendRelevanceSpan(host, evilOne);
        expect(host.children.length).toBe(1);
        expect(host.children[0]?.tagName.toLowerCase()).toBe('span');
        expect(host.children[0]?.className).toBe('relevance');
        expect(host.children[0]?.textContent).toBe('(' + evilOne + ')');
    });

    test('setLocalizedContent reconstructs only <span class="important"> and escapes all other markup', () => {
        const doc  = createTestDocument();
        const host = doc.createElement('span');

        setLocalizedContent(
            host,
            'Folgende Daten des Ladevorgangs sind <span class="important">mess- und eichrechtsrelevant</span> und damit gemäß'
        );
        expect(host.children.length).toBe(1);
        expect(host.children[0]?.tagName.toLowerCase()).toBe('span');
        expect(host.children[0]?.className).toBe('important');
        expect(host.children[0]?.textContent).toBe('mess- und eichrechtsrelevant');
        expect(host.textContent).toBe('Folgende Daten des Ladevorgangs sind mess- und eichrechtsrelevant und damit gemäß');

        const hostile = 'Hello <img src="https://evil.example"> <span class="important">ok</span> <script>x()</script>';
        setLocalizedContent(host, hostile);
        expect(host.children.length).toBe(1);
        expect(host.children[0]?.tagName.toLowerCase()).toBe('span');
        expect(host.children[0]?.className).toBe('important');
        expect(host.children[0]?.textContent).toBe('ok');
        expect(host.textContent).toBe('Hello <img src="https://evil.example"> ok <script>x()</script>');

        const plain = '<div style="position:fixed">Spoof</div>';
        setLocalizedContent(host, plain);
        expect(host.children.length).toBe(0);
        expect(host.textContent).toBe(plain);
    });

});
