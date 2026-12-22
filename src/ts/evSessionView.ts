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
    EVSessionPanel,
    renderEVSessionSummaryBadge,
    type ChargeTransparencyRecord as chargeTransparencyRecord,
    type IEVRenderOptions
} from '@open-charging-cloud/chargy-gui';

// Both views show nothing but the result ChargyCore stored while it verified
// the record. Core replaces or removes whatever a loaded file claims in this
// place, so there is no second calculation here that could disagree with it.
// Sessions without vehicle data and calibration certificates have no result
// and therefore look exactly as before.

/** The one-line vehicle verdict on the card of a charging session. */
export function appendEVSessionSummary(parent:          HTMLElement,
                                       chargingSession: chargeTransparencyRecord.IChargingSession,
                                       options:         IEVRenderOptions): HTMLElement | null
{

    const result = chargingSession.evVerificationResult;

    if (result === undefined)
        return null;

    const row = parent.appendChild(parent.ownerDocument.createElement('div'));
    row.className = "evSummaryRow";
    row.appendChild(renderEVSessionSummaryBadge(result, parent.ownerDocument, options));

    return row;

}

/** Vehicle measurements, reconciliation and calibration certificates of a charging session. */
export function appendEVSessionPanel(parent:          HTMLElement,
                                     chargingSession: chargeTransparencyRecord.IChargingSession,
                                     options:         IEVRenderOptions): HTMLElement | null
{

    const result = chargingSession.evVerificationResult;

    if (result === undefined)
        return null;

    // Attached only once it is complete: a failing view leaves no half panel behind.
    const root = parent.ownerDocument.createElement('section');
    new EVSessionPanel(root, options).render(chargingSession, result);

    return parent.appendChild(root);

}
