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
import {
    VerificationReview,
    captureVerificationInputs,
    renderVerificationReview,
    type IApplicationIdentityInput,
    type IFileInfo,
    type IValidationRules,
    type ReviewExport
} from '@open-charging-cloud/chargy-gui';

/**
 * Verification reports: a Verification Evidence Package (`.vep`) or the long-term chain
 * around one (`.vepl`), created here or read from a file.
 *
 * Nothing in here signs or sends anything. This application has no key that identifies who
 * runs it and pins no key of anybody else, so a report it creates is unsigned, and the
 * signatures of an opened report are listed as claims that were not checked.
 */

//#region Which of the loaded files are a report

interface NamedFile { readonly name: string }

export type VerificationReportSelection<TFile extends NamedFile> =
    /** No report among them: the ordinary detection of the format applies. */
    | { readonly outcome: 'none' }
    /** A report together with other files, or several reports. */
    | { readonly outcome: 'ambiguous' }
    | { readonly outcome: 'report'; readonly file: TFile };

/** A report replaces the whole screen, so it is opened alone and never merged with other files. */
export function selectVerificationReport<TFile extends NamedFile>(files: readonly TFile[]): VerificationReportSelection<TFile> {

    const report = files.find(file => /\.vepl?$/i.test(file.name.trim()));

    if (report === undefined)
        return { outcome: 'none' };

    return files.length === 1
               ? { outcome: 'report', file: report }
               : { outcome: 'ambiguous' };

}

//#endregion

//#region Open and create

/** Whether the report comes from a file or from a run of this application just now. */
export type VerificationReportOrigin = 'opened' | 'created';

/** An unsigned package opens as well, and is shown as unsigned. */
export function openVerificationReport(data: ArrayBuffer | Uint8Array): VerificationReview {
    return VerificationReview.openPackage(new Uint8Array(data), { allowUnsigned: true });
}

/**
 * Copies of the loaded bytes, taken before anything parses, expands or merges them, or null
 * where no report can be made of them: a file could not be read, there are too many bytes,
 * or a text was extracted from a picture, so that it is not what the user loaded.
 */
export function captureReportInputs(files: readonly IFileInfo[]): IFileInfo[] | null {

    if (files.some(file => file.info !== undefined))
        return null;

    try {
        return captureVerificationInputs(files);
    }
    catch {
        return null;
    }

}

/**
 * Not a transcript of the screen: Core verifies the captured files again, offline and on their
 * own, so the report states only what these files alone show and anyone can replay it.
 */
export async function createVerificationReport(files:            readonly IFileInfo[],
                                               application:      IApplicationIdentityInput,
                                               validationRules:  IValidationRules,
                                               createdAt:        Date = new Date()): Promise<VerificationReview> {

    return VerificationReview.create(
               files,
               {
                   application,
                   verification: { createdAt, validationRules }
               },
               { allowUnsigned: true }
           );

}

//#endregion

//#region Show

export interface VerificationReportViewOptions {
    readonly language:         string;
    readonly localize:         (key: string) => string;
    readonly origin:           VerificationReportOrigin;
    /** The rules this application verifies with. A replay never uses those of the archive. */
    readonly validationRules:  () => IValidationRules;
    readonly onExport:         (file: ReviewExport) => void | Promise<void>;
}

export function renderVerificationReport(review:   VerificationReview,
                                         doc:      Document,
                                         options:  VerificationReportViewOptions): HTMLElement {

    const panel = doc.createElement('div');
    panel.className = 'verificationReportPanel';
    panel.setAttribute('data-report-origin', options.origin);

    // What an opened report is, it says itself.
    if (options.origin === 'created')
    {
        const note = panel.appendChild(doc.createElement('p'));
        note.className   = 'verificationReportNote';
        note.textContent = options.localize('verificationReportCreatedNote');
    }

    panel.appendChild(renderVerificationReview(review, doc, {
        language:       options.language,
        localize:       options.localize,
        onExport:       options.onExport,
        replayOptions:  () => ({
            trust:         { allowUnsigned: true },
            verification:  { validationRules: options.validationRules() }
        })
    }));

    return panel;

}

//#endregion
