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

export type LocalizeMessage = (key: string) => string;

export function formatLocalizedDuration(milliseconds:  number,
                                        localize:      LocalizeMessage,
                                        compact:       boolean = false): string {
    if (!Number.isFinite(milliseconds) || milliseconds < 1000)
        return "";

    const totalSeconds = Math.floor(milliseconds / 1000);
    const days         = Math.floor(totalSeconds / 86400);
    const hours        = Math.floor((totalSeconds % 86400) / 3600);
    const minutes      = Math.floor((totalSeconds % 3600) / 60);
    const seconds      = totalSeconds % 60;

    const hoursShort   = localize("durationHoursShort");
    const minutesShort = localize("durationMinutesShort");
    const secondsShort = localize("durationSecondsShort");

    if (days > 1)
        return `${days} ${localize("durationDays")} ${hours} ${hoursShort} ${minutes} ${minutesShort} ${seconds} ${secondsShort}`;

    if (days === 1)
        return `${days} ${localize("durationDay")} ${hours} ${hoursShort} ${minutes} ${minutesShort} ${seconds} ${secondsShort}`;

    if (hours > 0)
        return `${hours} ${hoursShort} ${minutes} ${minutesShort} ${seconds} ${secondsShort}`;

    if (minutes > 0) {
        const minLabel = compact ? minutesShort : localize("durationMinutes");
        const secLabel = compact ? secondsShort : localize("durationSeconds");
        return `${minutes} ${minLabel} ${seconds} ${secLabel}`;
    }

    const secLabel = compact ? secondsShort : localize("durationSeconds");
    return `${seconds} ${secLabel}`;
}
