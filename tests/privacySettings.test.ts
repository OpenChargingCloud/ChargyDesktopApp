import { describe, expect, test } from 'vitest';
import {
    DEFAULT_PRIVACY_SETTINGS,
    parsePrivacySettings,
    serializePrivacySettings
} from '../src/ts/privacySettings.js';

describe('privacySettings', () => {

    test('defaults to offline Privacy-by-Default when unset or malformed', () => {
        expect(DEFAULT_PRIVACY_SETTINGS).toEqual({
            checkForUpdatesOnStart: false,
            loadExternalMapTiles:   false
        });
        expect(parsePrivacySettings(null)).toEqual(DEFAULT_PRIVACY_SETTINGS);
        expect(parsePrivacySettings(undefined)).toEqual(DEFAULT_PRIVACY_SETTINGS);
        expect(parsePrivacySettings('')).toEqual(DEFAULT_PRIVACY_SETTINGS);
        expect(parsePrivacySettings('not-json')).toEqual(DEFAULT_PRIVACY_SETTINGS);
        expect(parsePrivacySettings('null')).toEqual(DEFAULT_PRIVACY_SETTINGS);
        expect(parsePrivacySettings('[]')).toEqual(DEFAULT_PRIVACY_SETTINGS);
    });

    test('only accepts strict boolean true values and ignores truthy non-booleans', () => {
        expect(parsePrivacySettings(JSON.stringify({
            checkForUpdatesOnStart: 'true',
            loadExternalMapTiles:   1
        }))).toEqual({
            checkForUpdatesOnStart: false,
            loadExternalMapTiles:   false
        });

        expect(parsePrivacySettings(JSON.stringify({
            checkForUpdatesOnStart: true,
            loadExternalMapTiles:   false
        }))).toEqual({
            checkForUpdatesOnStart: true,
            loadExternalMapTiles:   false
        });
    });

    test('round-trips valid settings via serializePrivacySettings', () => {
        const enabled = {
            checkForUpdatesOnStart: true,
            loadExternalMapTiles:   true
        };
        expect(parsePrivacySettings(serializePrivacySettings(enabled))).toEqual(enabled);
    });

});
