/*
 * Copyright (c) 2018-2026 GraphDefined GmbH <achim.friedland@graphdefined.com>
 * This file is part of Chargy Desktop App <https://github.com/OpenChargingCloud/ChargyDesktopApp>
 *
 * Licensed under the Affero GPL license, Version 3.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.gnu.org/licenses/agpl.html
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// Safe DOM helpers that never invoke HTML parsing (no innerHTML / outerHTML).
// All dynamic values are inserted exclusively via textContent or Text nodes.

const importantSpanPattern = /<span class="important">([^<]*)<\/span>/g;

export function clearElement(element: Element): void {
    while (element.firstChild !== null)
        element.removeChild(element.firstChild);
}

function replaceContent(element: Element, ...nodes: Node[]): void {
    clearElement(element);
    for (const node of nodes)
        element.appendChild(node);
}

export function createIcon(iconClass: string, doc: Document = document): HTMLElement {
    const icon     = doc.createElement("i");
    icon.className = iconClass;
    icon.setAttribute("aria-hidden", "true");
    return icon;
}

export function makeKeyboardActivatable(element: HTMLElement, onActivate: () => void): void {
    element.tabIndex = 0;
    element.setAttribute("role", "button");
    element.addEventListener("keydown", (event: KeyboardEvent) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onActivate();
        }
    });
}

export function setIcon(element: Element, iconClass: string): void {
    replaceContent(element, createIcon(iconClass, element.ownerDocument));
}

export function setIconAndText(element:    Element,
                               iconClass:  string,
                               text:       string,
                               separator:  string = " "): void {
    const doc = element.ownerDocument;
    replaceContent(
        element,
        createIcon(iconClass, doc),
        doc.createTextNode(separator + text)
    );
}

export function createDiv(parent:     Element,
                          className?: string,
                          text?:      string): HTMLDivElement {
    const div = parent.ownerDocument.createElement("div");
    if (className !== undefined)
        div.className = className;
    if (text !== undefined)
        div.textContent = text;
    parent.appendChild(div);
    return div;
}

export function createKeyValueDiv(parent:     Element,
                                  className:  string,
                                  label:      string,
                                  value:      string): HTMLDivElement {
    const rowDiv = createDiv(parent, className);
    createDiv(rowDiv, className + "Id",    label);
    createDiv(rowDiv, className + "Value", value);
    return rowDiv;
}

export function setSpanText(element:    Element,
                            className:  string,
                            text:       string): void {
    const span       = element.ownerDocument.createElement("span");
    span.className   = className;
    span.textContent = text;
    replaceContent(element, span);
}

export function setTwoLineText(element:    Element,
                               firstLine:  string | null | undefined,
                               secondLine: string): void {
    const doc = element.ownerDocument;
    if (firstLine != null) {
        replaceContent(
            element,
            doc.createTextNode(firstLine),
            doc.createElement("br"),
            doc.createTextNode(secondLine)
        );
    }
    else
        element.textContent = secondLine;
}

export function appendRelevanceSpan(parent: Element, relevance: string): void {
    const doc        = parent.ownerDocument;
    const span       = doc.createElement("span");
    span.className   = "relevance";
    span.textContent = "(" + relevance + ")";
    parent.appendChild(doc.createTextNode(" "));
    parent.appendChild(span);
}

// Renders localized UI strings without HTML parsing. Only the fixed inline
// highlight <span class="important">...</span> used by chargy-core's
// signatureRelevantDataIntro translation is reconstructed as a <span> element;
// every other character or tag is rendered strictly as plain text.
export function setLocalizedContent(element: Element, message: string): void {
    if (!message.includes('<span class="important">')) {
        element.textContent = message;
        return;
    }

    const doc   = element.ownerDocument;
    const nodes = new Array<Node>();
    let lastIndex = 0;

    importantSpanPattern.lastIndex = 0;
    let match = importantSpanPattern.exec(message);
    while (match !== null) {
        if (match.index > lastIndex)
            nodes.push(doc.createTextNode(message.slice(lastIndex, match.index)));

        const span       = doc.createElement("span");
        span.className   = "important";
        span.textContent = match[1] ?? "";
        nodes.push(span);

        lastIndex = match.index + match[0].length;
        match     = importantSpanPattern.exec(message);
    }

    if (lastIndex < message.length)
        nodes.push(doc.createTextNode(message.slice(lastIndex)));

    replaceContent(element, ...nodes);
}
