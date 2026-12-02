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

export interface PrivacySettings {
    readonly checkForUpdatesOnStart: boolean;
    readonly loadExternalMapTiles:   boolean;
}

export const PRIVACY_SETTINGS_STORAGE_KEY = "ChargyPrivacySettings";

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
    checkForUpdatesOnStart: false,
    loadExternalMapTiles:   false
};

/**
 * Parse persisted privacy settings fail-closed: any missing, malformed, or
 * non-boolean field falls back to `false` (Privacy-by-Default / offline).
 */
export function parsePrivacySettings(raw: string | null | undefined): PrivacySettings {
    if (typeof raw !== "string" || raw.trim() === "")
        return { ...DEFAULT_PRIVACY_SETTINGS };

    try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
            return { ...DEFAULT_PRIVACY_SETTINGS };

        const record = parsed as Record<string, unknown>;
        return {
            checkForUpdatesOnStart: record["checkForUpdatesOnStart"] === true,
            loadExternalMapTiles:   record["loadExternalMapTiles"]   === true
        };
    }
    catch {
        return { ...DEFAULT_PRIVACY_SETTINGS };
    }
}

export function serializePrivacySettings(settings: PrivacySettings): string {
    return JSON.stringify({
        checkForUpdatesOnStart: settings.checkForUpdatesOnStart,
        loadExternalMapTiles:   settings.loadExternalMapTiles
    });
}
