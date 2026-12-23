import {readLiveSessionDocument} from '@open-charging-cloud/chargy-gui';
import {observeRejectedLiveCandidate,restoreObservedLive,prepareLivePOIState,originalLiveInput,checkLivePOISession} from './livePOISession';
import type {LivePOIState,LivePOICheck} from './livePOISession';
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
    Chargy,
    ChargyInterfaces           as chargyInterfaces,
    ChargeTransparencyLiveLink as chargeTransparencyLiveLink,
    ChargeTransparencyRecord   as chargeTransparencyRecord,
    PublicKeyInfo              as publicKeyInfo,
    SimpleURL                  as simpleURL,
    OCMF,
    readQRCodeTextFromImageData,
    ocmfSessionMaterial,
    verifyOCMFSessionWithMeterKey,
    verifyHistoricalOCMFSession,
    readOCMFSessionPriceContext,
    verifyOCMFPriceStart,
    compareOCMFPriceRates,
    renderMeasurementValueDetails,
    SessionElementRegistry,
    setDefaultPOIFetch
}                                       from '@open-charging-cloud/chargy-gui'
import * as chargyLib                   from '@open-charging-cloud/chargy-gui'

// import { Chargy }                       from '@open-charging-cloud/chargy-gui'
// import { readQRCodeTextFromImageData }  from '@open-charging-cloud/chargy-gui'
// import * as chargyInterfaces            from '@open-charging-cloud/chargy-gui'
// import * as chargeTransparencyRecord    from '@open-charging-cloud/chargy-gui'
// import * as chargeTransparencyLiveLink  from '@open-charging-cloud/chargy-gui'
// import * as publicKeyInfo               from '@open-charging-cloud/chargy-gui'
// import * as chargyLib                   from '@open-charging-cloud/chargy-gui'
// import { toSessionVerificationResults } from '@open-charging-cloud/chargy-gui'
import Chart                            from 'chart.js/auto';
import type { Plugin, TooltipItem }     from 'chart.js';
import guiPackageJson                   from '@open-charging-cloud/chargy-gui/package.json'
import corePackageJson                  from '@open-charging-cloud/chargy-gui/core/package.json'

import Decimal                          from 'decimal.js';
import * as L                           from 'leaflet';
import { getMimeTypeFromFileName }      from './fileTypes';
import { toHttpResult }                 from './httpResult';
import { poiFetch }                     from './poiFetch';
import 'leaflet.awesome-markers';
import '@fortawesome/fontawesome-free/css/all.min.css';
import '../css/chargy.scss';

import { calculateBETTariffTotal }     from './betTariffCosts';
import {
    findExternalURLRule,
    isWithinURLPrefixAfterQueryAppend,
    parseExternalURLConfig,
    parseExternalURLConfigMode,
    type ExternalURLRule
}                                      from './deepLinks';
import {
    defaultTrustedPayloadBytes,
    emptyTrustedOriginsStore,
    findTrustedOrigin,
    isLoopbackHost,
    maximumRefreshSeconds,
    minimumRefreshSeconds,
    parseTrustedOriginsStore,
    pollTargetProblem,
    pruneExpiredTrustedOrigins,
    removeTrustedOrigin,
    sanitizeRetentionMonths,
    sanitizeTrustLabel,
    serializeTrustedOriginsStore,
    touchTrustedOrigin,
    trustLabelForOrigin,
    transportProtocolProblem,
    trustedOriginExpiry,
    upsertTrustedOrigin,
    type ITransportAllowances,
    type ITrustedOriginsStore
}                                      from './liveLinkTrust';
import {
    transportAllowancesOf,
    transportAllowanceWarnings
}                                      from './buildFlags';
import {
    customRequestHeaders,
    resolveRequestHeaders,
    type ICustomHeader
}                                      from './liveLinkHeaders';
import {
    documentSignatureState,
    liveLinkVerificationResult,
    measurementValueState,
    meterValueSessionState,
    worstLiveLinkState
}                                      from './liveLinkStatus';
import type { LiveLinkOverallState }   from './liveLinkStatus';
import { requestLiveLink, type LiveLinkPollFailure, type LiveLinkFetchResult } from './liveLinkPolling';
import {
    parseScannedTrustAnchor,
    renderTrustAnchorPreview,
    type TrustAnchorPreview
}                                      from './trustAnchorPreview';
import { TrustStore, trustAnchorStorageId } from './trustStore';
import { TrustManagement }             from './trustManagement';
import {POIWitnessTrustStore} from './poiWitnessTrust';
import {loadPricePublicationReceipts} from './pricePublicationData';
import {pricePublicationOfferHashes,PriceStatement} from '@open-charging-cloud/chargy-gui/wwcp-poi';
import { bundledTrustedPublicKeys }    from './bundledTrustedPublicKeys';
import type { StoredTrustAnchor }      from './trustStore';
import { findTrustAnchorImport }       from './trustAnchorImport';
import { downloadTrustAnchorData, parseTrustAnchorData, validateTrustAnchorData, validateHistoricalReferenceData } from './trustAnchorData';
import type { LoadedTrustAnchorData, StoredTrustAnchorData } from './trustAnchorData';
import { renderTrustAnchorData }       from './trustAnchorDataView';
import { replaceSessionPOIEvidence, evidenceForSession, exportSessionPOIEvidence, hasSessionPOIContext, liveEVSEId, readSessionPOIEvidence, sessionEVSEId } from './sessionPOIData';
import type { SessionPOIEvidence } from './sessionPOIData';
import { SessionPOIPanel } from './sessionPOIPanel';
import { appendEVSessionPanel, appendEVSessionSummary } from './evSessionView';
import { applicationIdentityInput, buildCommit } from './applicationIdentity';
import {
    captureReportInputs,
    createVerificationReport,
    openVerificationReport,
    renderVerificationReport,
    selectVerificationReport,
    type VerificationReportOrigin
}                                      from './verificationReport';
import { POITrustService, POIHistoryError } from './poiTrustContext';
import { parseJSON, isObject, TrustAnchor, parseSessionPriceEvidence, parseHistoricalMeterEvidence, HISTORICAL_METER_EVIDENCE_CONTEXT } from '@open-charging-cloud/chargy-gui/wwcp-poi';
import type {JSONValue} from '@open-charging-cloud/chargy-gui/wwcp-poi';
import {loadSessionPriceEvidence} from './sessionPriceData';
import type {SessionPriceDocument} from './sessionPriceData';
import type {SessionPriceCheck} from './sessionPricePanel';
import type { SessionMeterKeyCheck } from './sessionMeterKeyView';
import { SessionEvidenceStore } from './sessionEvidenceStore';
import {
    appendRelevanceSpan,
    clearElement,
    createDiv,
    createKeyValueDiv,
    makeKeyboardActivatable,
    setIcon,
    setIconAndText,
    setLocalizedContent,
    setSpanText,
    setTwoLineText
}                                      from './domHelpers';
import { formatLocalizedDuration }     from './i18nFormatting';
import {
    PRIVACY_SETTINGS_STORAGE_KEY,
    parsePrivacySettings,
    serializePrivacySettings,
    type PrivacySettings
}                                      from './privacySettings';
// import {
//     normalizePublicKeys,
//     tryParseStandalonePublicKeys
// }                                      from './publicKeys';

declare const __CHARGY_CORE_NPM_INTEGRITY__: string;

type DetectionResult = Awaited<ReturnType<Chargy["DetectAndConvertContentFormat"]>>;

type DetectionOptions = {
    prepareUI?: boolean;
    onError?:   (result: chargyInterfaces.ISessionCryptoResult) => void;
    liveReload?: boolean;
    recoveredLive?:LivePOIState;
    signal?: AbortSignal;
    isCurrent?:  () => boolean;
};

type LiveLinkPollResult =
    | { kind: "unchanged" | "updated", origin: string }
    | { kind: "failed", failures: LiveLinkPollFailure[] };

type LiveLinkOriginChoice = "once" | "always" | "deny";

type LiveLinkPollTarget = {
    url:              URL;
    maxPayloadBytes:  number;
    prefix?:          string;
};

type LiveLinkTrustState =
    | { kind: "installation" }
    | { kind: "session"      }
    | { kind: "always", since?: string|undefined }
    | { kind: "denied"       }
    | { kind: "ask"          }
    | { kind: "unavailable"  };

const supportedLanguages = [ "de", "en" ] as const;

type SupportedLanguage = typeof supportedLanguages[number];
type SessionWarning = chargyInterfaces.IWarning & {
    source?: string;
};
type MeasurementPhenomenon = {
    name?:         string;
    obis?:         string;
    unit?:         string;
    unitEncoded?:  number;
    valueType?:    string;
    scale?:        number;
};
type ChargingProgressChartMode = "energy" | "power";
type MeasurementValuesViewMode = "measurements" | ChargingProgressChartMode;
type ChargingProgressChart = Chart<'bar', number[]>;
type ChargingProgressChartPoint = {
    x:                   number;
    y:                   number;
    start:               number;
    end:                 number;
    intervalLabel:       string;
    isValidSignature:    boolean;
    signatureStatusText: string;
};
type ChargingProgressTickStatus = {
    timestamp:        number;
    isValidSignature: boolean;
};
type ChargingProgressChartData = {
    points:         ChargingProgressChartPoint[];
    tickTimestamps: number[];
    tickStatuses:   ChargingProgressTickStatus[];
    unit:           string;
    datasetLabel:   string;
    yAxisLabel:     string;
};

type DependencyMap = Record<string, string | undefined>;
type AppPackageJson = {
    version:           string;
    devDependencies?:  DependencyMap;
    dependencies?:     DependencyMap;
    [key: string]:     unknown;
};

const coreDependencies = corePackageJson.dependencies as DependencyMap | undefined;

function dependencyVersion(dependencies: DependencyMap | undefined, dependencyName: string): string {
    return (dependencies?.[dependencyName] ?? coreDependencies?.[dependencyName])?.replace(/[^\d.]/g, "") ?? "";
}

function formatHashValue(hashValue: string): string {
    return hashValue.match(/.{1,8}/g)?.join(" ") ?? "";
}

function sha512HexFromSubresourceIntegrity(integrity: string): string {

    const sha512Prefix = "sha512-";
    const sha512Token  = integrity.split(/\s+/).find(token => token.startsWith(sha512Prefix));

    if (sha512Token == null)
        return "";

    try
    {
        return Array.from(atob(sha512Token.substring(sha512Prefix.length)),
                          char => char.charCodeAt(0).toString(16).padStart(2, "0")).join("");
    }
    catch
    {
        return "";
    }

}

function getTextFromMultilanguageText(text: chargyLib.I18NString | undefined | null,
                                      language: SupportedLanguage,
                                      fallback: string = ""): string {

    return text?.[language] ??
           text?.["en"]   ??
           text?.["de"]   ??
           Object.values(text ?? {}).find((value): value is string => typeof value === "string") ??
           fallback;

}

function getObjectName(value: string | { name?: string | undefined } | undefined | null): string {

    if (typeof value === "string")
        return value;

    return value?.name ?? "";

}

// function getFirstMeasurementPhenomenon(phenomena: unknown[] | undefined): MeasurementPhenomenon | undefined {

//     const phenomenon = phenomena?.[0];

//     if (typeof phenomenon !== "object" || phenomenon === null)
//         return undefined;

//     const record: Record<string, unknown> = phenomenon as Record<string, unknown>;
//     const result: MeasurementPhenomenon = {};

//     if (typeof record["name"]        === "string") result.name        = record["name"];
//     if (typeof record["obis"]        === "string") result.obis        = record["obis"];
//     if (typeof record["unit"]        === "string") result.unit        = record["unit"];
//     if (typeof record["unitEncoded"] === "number") result.unitEncoded = record["unitEncoded"];
//     if (typeof record["valueType"]   === "string") result.valueType   = record["valueType"];
//     if (typeof record["scale"]       === "number") result.scale       = record["scale"];

//     return result;

// }


type OCMF_BET_TariffText  = NonNullable<ReturnType<typeof chargyLib.tryParseOCMFBonnTariffText>>;
type Localize             = (key: string) => string;

function appendChargingTariffValue(parent: HTMLElement, value: unknown): void {

    if (Array.isArray(value))
    {
        const arrayDiv = parent.appendChild(document.createElement('div'));
        arrayDiv.classList.add("tariffArray");

        for (const [index, entry] of value.entries())
        {
            const itemDiv = arrayDiv.appendChild(document.createElement('div'));
            itemDiv.classList.add("tariffArrayItem");

            const indexDiv = itemDiv.appendChild(document.createElement('div'));
            indexDiv.classList.add("tariffArrayIndex");
            indexDiv.textContent = "[" + index.toString() + "]";

            const valueDiv = itemDiv.appendChild(document.createElement('div'));
            valueDiv.classList.add("tariffArrayValue");
            appendChargingTariffValue(valueDiv, entry);
        }

        return;
    }

    if (Decimal.isDecimal(value))
    {
        parent.textContent = value.toString();
        return;
    }

    if (value !== null && typeof value === "object")
    {
        const objectDiv = parent.appendChild(document.createElement('div'));
        objectDiv.classList.add("tariffObject");

        for (const [key, entry] of Object.entries(value))
        {
            const propertyDiv = objectDiv.appendChild(document.createElement('div'));
            propertyDiv.classList.add("tariffProperty");
            if (Array.isArray(entry) ||
                (entry !== null && typeof entry === "object" && !Decimal.isDecimal(entry)))
            {
                propertyDiv.classList.add("tariffComplexProperty");
            }

            const keyDiv = propertyDiv.appendChild(document.createElement('div'));
            keyDiv.classList.add("tariffKey");
            keyDiv.textContent = key;

            const valueDiv = propertyDiv.appendChild(document.createElement('div'));
            valueDiv.classList.add("tariffValue");
            appendChargingTariffValue(valueDiv, entry);
        }

        return;
    }

    if (value === null)
        parent.textContent = "null";
    else if (typeof value === "string")
        parent.textContent = value;
    else if (typeof value === "number" || typeof value === "bigint" || typeof value === "boolean")
        parent.textContent = value.toString();
    else if (value === undefined)
        parent.textContent = "undefined";
    else
        parent.textContent = "";

}

function betTariffPriceLabel(componentType: string,
                             localize:     Localize): string {

    switch (componentType)
    {
        case "FLAT":
            return localize("BET tariff start fee");
        case "ENERGY":
            return localize("BET tariff energy price");
        case "TIME":
            return localize("BET tariff time price");
        case "PARKING_TIME":
            return localize("BET tariff blocking fee");
        default:
            return localize("BET tariff price");
    }

}

function formatBETTariffPrice(component: chargyInterfaces.IPriceComponent,
                              tariff:    OCMF_BET_TariffText,
                              language:  SupportedLanguage): string {

    const centsPerMinute = component.type === "PARKING_TIME" &&
                           (tariff.code === "001" || tariff.code === "002")
                               ? tariff.blockingFeeCentsPerMinute
                               : component.type === "TIME" && tariff.code === "003"
                                     ? tariff.timeFeeCentsPerMinute
                                     : undefined;

    if (centsPerMinute !== undefined)
    {
        const formattedEuros = new Intl.NumberFormat(
                                   language === "de" ? "de-DE" : "en-US",
                                   {
                                       minimumFractionDigits: 2,
                                       maximumFractionDigits: 2
                                   }
                               ).format(centsPerMinute / 100);

        return formattedEuros + " €/min";
    }

    const price = Decimal.isDecimal(component.price)
                      ? component.price.toNumber()
                      : Number(component.price);

    const formattedPrice = new Intl.NumberFormat(
                               language === "de" ? "de-DE" : "en-US",
                               {
                                   minimumFractionDigits: 2,
                                   maximumFractionDigits: 2
                               }
                           ).format(price);

    switch (component.type)
    {
        case "ENERGY":
            return formattedPrice + " €/kWh";
        case "TIME":
        case "PARKING_TIME":
            return formattedPrice + " €/h";
        default:
            return formattedPrice + " €";
    }

}

function formatBETEuroAmount(amount:   Decimal,
                             language: SupportedLanguage): string {

    return new Intl.NumberFormat(
               language === "de" ? "de-DE" : "en-US",
               {
                   minimumFractionDigits: 2,
                   maximumFractionDigits: 2
               }
           ).format(amount.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()) + " €";

}

function betTariffRestrictionText(tariff:       OCMF_BET_TariffText,
                                  element:      chargyInterfaces.IChargingTariffElement,
                                  elementIndex: number,
                                  language:     SupportedLanguage,
                                  localize:     Localize): string | undefined {

    if (tariff.code === "002" && elementIndex > 0)
        return localize("BET tariff applies after charging");

    const minimumDuration = element.restrictions?.min_duration;
    if (minimumDuration === undefined)
        return undefined;

    const minutes = minimumDuration / 60;
    const formattedMinutes = new Intl.NumberFormat(
                                 language === "de" ? "de-DE" : "en-US",
                                 { maximumFractionDigits: 2 }
                             ).format(minutes);
    const template = localize(minutes === 1
                                  ? "BET tariff applies after one minute"
                                  : "BET tariff applies after minutes");

    return template.replace("{minutes}", formattedMinutes);

}

function showDecodedOCMFTariff(parent:   HTMLElement,
                               tariff:   chargyInterfaces.IChargingTariff,
                               language: SupportedLanguage,
                               localize: Localize): boolean {

    const interpretedTariff = chargyLib.tryParseOCMFBonnTariffText(tariff["@id"]);

    if (interpretedTariff === undefined ||
        tariff.elements === undefined ||
        tariff.elements.length === 0)
    {
        return false;
    }

    const decodedTariffDiv = parent.appendChild(document.createElement('div'));
    decodedTariffDiv.classList.add("decodedTariff");

    for (const [elementIndex, element] of tariff.elements.entries())
    {
        const elementDiv = decodedTariffDiv.appendChild(document.createElement('div'));
        elementDiv.classList.add("betTariffElement");

        const restrictionText = betTariffRestrictionText(interpretedTariff,
                                                         element,
                                                         elementIndex,
                                                         language,
                                                         localize);
        if (restrictionText !== undefined)
        {
            elementDiv.classList.add("restricted");

            const restrictionDiv = elementDiv.appendChild(document.createElement('div'));
            restrictionDiv.classList.add("betTariffRestriction");
            restrictionDiv.textContent = restrictionText;
        }

        const pricesDiv = elementDiv.appendChild(document.createElement('div'));
        pricesDiv.classList.add("betTariffPrices");

        for (const component of element.price_components)
        {
            const priceDiv = pricesDiv.appendChild(document.createElement('div'));
            priceDiv.classList.add("betTariffPrice");

            const labelDiv = priceDiv.appendChild(document.createElement('div'));
            labelDiv.classList.add("label");
            labelDiv.textContent = betTariffPriceLabel(component.type, localize);

            const amountDiv = priceDiv.appendChild(document.createElement('div'));
            amountDiv.classList.add("amount");
            amountDiv.textContent = formatBETTariffPrice(component, interpretedTariff, language);
        }
    }

    return true;

}

function showGenericChargingTariff(parent: HTMLElement,
                                   tariff: chargyInterfaces.IChargingTariff): boolean {

    const tariffEntries = Object.entries(tariff).filter(([key]) => key !== "@id");
    if (tariffEntries.length === 0)
        return false;

    const structuredTariffDiv = parent.appendChild(document.createElement('div'));
    structuredTariffDiv.classList.add("structuredTariff");

    appendChargingTariffValue(structuredTariffDiv, Object.fromEntries(tariffEntries));

    return true;

}

function showChargingTariff(parent:   HTMLElement,
                            tariff:   chargyInterfaces.IChargingTariff,
                            language: SupportedLanguage,
                            localize: Localize): boolean {

    return showDecodedOCMFTariff(parent, tariff, language, localize) ||
           showGenericChargingTariff(parent, tariff);

}


// The desktop release manifest also carries platform information and legacy
// hash names that are not part of ChargyCore's generic version interfaces.
type AppVersionSignature = chargyInterfaces.IVersionSignature & {
    comment?: unknown;
};
type AppVersionPackage = Omit<chargyInterfaces.IVersionPackage, "signatures"> & {
    platform?: string;
    platforms?: string[];
    isInstaller?: boolean | null;
    // Preserve the historical field when constructing signed manifest bytes.
    additonalInfo?: unknown;
    cryptoHashes: chargyInterfaces.ICryptoHashes & { SHA512?: string };
    signatures?: AppVersionSignature[] | null;
};
type AppVersion = Omit<chargyInterfaces.IVersion, "packages"> & {
    packages: AppVersionPackage[];
};
type AppVersions = Omit<chargyInterfaces.IVersions, "versions"> & {
    versions: AppVersion[];
};

interface ChargyElectronAPI {

    getAppContext(): {
        appEdition:             string;
        copyright:              string;
        commandLineArguments:   string[];
        cliFiles?:              string[];
        packageJson:            AppPackageJson;
        i18n:                   chargyLib.I18NDictionary;
        httpConfig:             [string, number];
        mapbox: {
            accessToken:            string;
            startGeoCoordinates:    [number, number];
            startMapZoom:           number;
        };
        fileToOpen:             string;
        isDebug:                boolean;
        noGUI:                  boolean;
        platform:               string;

        /** What --lang resolved to, for the modes that have no window. */
        cliLanguage?:           string;

        // What this run allows beyond the transport rules that hold
        // everywhere, as the main process resolved it. Optional because an
        // absent answer has to mean the strict rules, never the relaxed ones.
        transportAllowances?: {
            insecureTransports?:        boolean;
            privateNetworkTransports?:  boolean;
        };

        versions: {
            chrome?:                string;
            electron?:              string;
            node?:                  string;
            openssl?:               string;
        };
    };

    showSaveDialog():                                     Promise<string | undefined>;
    writeTextFile(fileName: string, content: string):     Promise<boolean>;
    saveVerificationReport(fileName: string, data: Uint8Array): Promise<boolean>;
    getApplicationArtifacts():                            Promise<chargyLib.IApplicationArtifact[]>;
    readFile(fileName: string):                           Promise<ArrayBuffer>;
    readClipboardText():                                  Promise<string>;
    readClipboardImage():                                 Promise<ArrayBuffer | null>;
    calculateApplicationHash():                           Promise<string>;
    openExternal(url: string):                            Promise<boolean>;
    readExternalURLConfig():                             Promise<string>;
    fetchLiveLink(url: string, maxPayloadBytes: number, prefix?: string, headers?: Record<string, string>, requestId?: string): Promise<LiveLinkFetchResult>;
    cancelLiveLink(requestId: string): void;
    completeHttpRequest(requestId: string, result: unknown):  void;
    setVerificationResult(result: unknown):                   boolean;

    on(channel: 'receiveReadClipboard', listener: ()                              => void): () => void;
    on(channel: 'receiveFileToOpen',    listener: (filename:  string)             => void): () => void;
    on(channel: 'receiveFilesToOpen',   listener: (filenames: string[])           => void): () => void;
    on(channel: 'receiveHttpRequest',   listener: (request:   ChargyHttpRequest)  => void): () => void;

}

interface ChargyHttpRequest {
    id:             string;
    operation:      'verify' | 'convert';
    pretty:         boolean;
    contentType?:   string;
    data:           ArrayBuffer;
}

declare global {
    interface Window {
        chargyElectron: ChargyElectronAPI;
    }
}

/** The record a report was created from, to which the back button returns. */
interface VerificationReportSource {
    readonly record:           chargeTransparencyRecord.IChargeTransparencyRecord;
    readonly inputs:           chargyInterfaces.IFileInfo[];
    readonly selectedSession:  chargeTransparencyRecord.IChargingSession | undefined;
}

export class ChargyApp {
    private readonly sessionPOISources = new WeakMap<object, readonly SessionPOIEvidence[]>();
    private readonly livePOIStates=new WeakMap<object,LivePOIState>();
    private readonly liveOriginalInputs=new WeakMap<object,string>();
    private sessionPOIPanel: SessionPOIPanel | null = null;
    // The report itself is kept, not its HTML, so that a language switch can draw it again.
    private currentVerificationReport: { readonly review: chargyLib.VerificationReview; readonly origin: VerificationReportOrigin; readonly source: VerificationReportSource | null } | null = null;
    private capturedReportInputs: chargyInterfaces.IFileInfo[] | null = null;
    private inputDetectionGeneration = 0;
    private qrCodeScannerEmbeddedStatement: StoredTrustAnchorData | null = null;
    private qrCodeScannerHistoricalReference = false;

    //#region Data

    private readonly map:                                L.Map;

    private readonly chargy:                             Chargy;
    private readonly sessionElements:                    SessionElementRegistry = new SessionElementRegistry();

    public           appEdition:                         string                            = "";
    public           copyright:                          string                            = "";
    public           versionsURL:                        string                            = "";
    public           defaultFeedbackEMail:               string[]                          = [];
    public           defaultFeedbackHotline:             string[]                          = [];
    public           defaultIssueURL:                    string                            = "";
    public           packageJson:                        AppPackageJson                    = { version: "0.0.0" };
    public           i18n:                               chargyLib.I18NDictionary          = {};
    public           UILanguage:                         SupportedLanguage                 = "en";

    private readonly electron:                           ChargyElectronAPI                 = window.chargyElectron;
    private readonly appContext:                         ReturnType<ChargyElectronAPI["getAppContext"]>;

    // What this run allows beyond the transport rules that hold everywhere.
    // The main process resolved it once at startup, so this is decided here
    // too, once, and is the same for every document the application sees.
    private readonly transportAllowances:                ITransportAllowances;

    private readonly commandLineArguments:               Array<string>                     = [];
    private readonly platform:                           string                            = "";

    private          currentAppInfos:                    AppVersions | null                = null;
    private          currentVersionInfos:                AppVersion | null                 = null;
    private          currentPackage:                     AppVersionPackage | null          = null;
    private          applicationHash:                    string                            = "";

    private readonly markers:                            L.Marker[]                        = [];
    private          minlat:                             number                            =  1000;
    private          maxlat:                             number                            = -1000;
    private          minlng:                             number                            =  1000;
    private          maxlng:                             number                            = -1000;

    private readonly chargingSessionCharts:              ChargingProgressChart[]           = [];
    private          measurementValuesViewMode:          MeasurementValuesViewMode         = "measurements";

    private readonly appDiv:                             HTMLDivElement;
    private readonly headlineDiv:                        HTMLDivElement;
    private readonly verifyframeDiv:                     HTMLDivElement;

    private readonly languageButton:                     HTMLButtonElement;
    private readonly languageMenuDiv:                    HTMLDivElement;
    private readonly languageFlagImage:                  HTMLImageElement;
    private readonly updateAvailableButton:              HTMLButtonElement;
    private readonly settingsButton:                     HTMLButtonElement;
    private readonly aboutButton:                        HTMLButtonElement;
    private readonly fullScreenButton:                   HTMLButtonElement;
    private readonly appQuitButton:                      HTMLButtonElement;

    private readonly updateAvailableScreen:              HTMLDivElement;
    private readonly inputDiv:                           HTMLDivElement;
    private readonly inputInfosDiv:                      HTMLDivElement;
    private readonly aboutScreenDiv:                     HTMLDivElement;
    private readonly settingsScreenDiv:                  HTMLDivElement;
    private readonly settingsMenuDiv:                    HTMLDivElement;
    private readonly settingsTrustManagementDiv:         HTMLDivElement;
    private readonly trustManagement:                    TrustManagement;
    private readonly trustStore = new TrustStore();
    private readonly settingsTrustedOriginsDiv:          HTMLDivElement;
    private readonly settingsTrustedOriginsEntry:        HTMLButtonElement;
    private readonly settingsPrivacyDiv:                 HTMLDivElement;
    private readonly settingsPrivacyEntry:               HTMLButtonElement;
    private readonly privacyCheckForUpdatesInput:        HTMLInputElement;
    private readonly privacyLoadMapTilesInput:           HTMLInputElement;
    private          privacySettings:                    PrivacySettings;
    private          mapboxTileLayer:                    L.TileLayer | null                = null;
    private          versionCheckRequested:              boolean                           = false;
    private readonly startUpdateCheck:                   () => void;
    private readonly noTrustedOriginsDiv:                HTMLDivElement;
    private readonly applicationHashDiv:                 HTMLDivElement;
    private readonly applicationHashValueDiv:            HTMLDivElement;
    private readonly chargyCoreHashDiv:                  HTMLDivElement;
    private readonly chargyCoreHashVersionSpan:          HTMLSpanElement;
    private readonly chargyCoreHashValueDiv:             HTMLDivElement;
    private readonly softwareInfosDiv:                   HTMLDivElement;
    private readonly openSourceLibsDiv:                  HTMLDivElement;
    private readonly chargingSessionScreenDiv:           HTMLDivElement;
    private readonly invalidDataSetsScreenDiv:           HTMLDivElement;
    private readonly verificationReportScreenDiv:        HTMLDivElement;
    private readonly verificationReportButton:           HTMLButtonElement;
    private readonly inputButtonsDiv:                    HTMLDivElement;
    private readonly backButton:                         HTMLButtonElement;
    private readonly exportButtonDiv:                    HTMLDivElement;
    private readonly exportButton:                       HTMLButtonElement;
    private readonly fileInputButton:                    HTMLButtonElement;
    private readonly fileInput:                          HTMLInputElement;
    private readonly qrScanButton:                       HTMLButtonElement;
    private readonly pasteButton:                        HTMLButtonElement;
    private readonly detailedInfosDiv:                   HTMLDivElement;
    private readonly errorTextDiv:                       HTMLDivElement;
    private readonly feedbackDiv:                        HTMLDivElement;

    private readonly showFeedbackSection:                boolean;
    private readonly feedbackMethodsDiv:                 HTMLDivElement;
    private readonly feedbackEMailAnchor:                HTMLAnchorElement;
    private readonly feedbackHotlineAnchor:              HTMLAnchorElement;
    private readonly showIssueTrackerButton:             HTMLButtonElement;
    private readonly issueTrackerText:                   HTMLDivElement;

    private readonly chargingTariffDetailsDiv:           HTMLDivElement;
    private readonly chargingTariffDetailsLeftButton:    HTMLButtonElement;

    private readonly chargingPeriodDetailsDiv:           HTMLDivElement;
    private readonly chargingPeriodDetailsLeftButton:    HTMLButtonElement;

    private readonly measurementsDetailsDiv:             HTMLDivElement;
    private readonly measurementsDetailsLeftButton:      HTMLButtonElement;

    private readonly issueTrackerDiv:                    HTMLDivElement;
    private readonly issueTrackerLeftButton:             HTMLButtonElement;
    private readonly privacyStatement:                   HTMLDivElement;
    private readonly showPrivacyStatement:               HTMLButtonElement;
    private readonly privacyStatementAccepted:           HTMLInputElement;
    private readonly sendIssueButton:                    HTMLButtonElement;

    private readonly pkiDetailsDiv:                      HTMLDivElement;
    private readonly liveLinkTrustDialogDiv:             HTMLDivElement;
    private readonly liveLinkTrustDocumentDiv:           HTMLDivElement;
    private readonly liveLinkTrustOriginsDiv:            HTMLDivElement;
    private readonly liveLinkTrustLeftButton:            HTMLButtonElement;
    private readonly trustedOriginsListDiv:              HTMLDivElement;
    private readonly trustRetentionEnabledInput:         HTMLInputElement;
    private readonly trustRetentionMonthsInput:          HTMLInputElement;
    private readonly pkiDetailsLeftButton:               HTMLButtonElement;

    private readonly qrCodeScannerDiv:                   HTMLDivElement;
    private readonly qrCodeScannerVideo:                 HTMLVideoElement;
    private readonly qrCodeScannerCanvas:                HTMLCanvasElement;
    private readonly qrCodeScannerStatusDiv:             HTMLDivElement;
    private readonly qrCodeScannerErrorDiv:              HTMLDivElement;
    private readonly qrCodeScannerResultDiv:             HTMLDivElement;
    private readonly qrCodeScannerResultText:            HTMLPreElement;
    private readonly qrCodeScannerRawContentDiv:         HTMLDivElement;
    private readonly qrCodeScannerTrustAnchorDiv:        HTMLDivElement;
    private readonly qrCodeScannerTrustAnchorActionsDiv: HTMLDivElement;
    private readonly qrCodeScannerURLActionsDiv:         HTMLDivElement;
    private readonly qrCodeScannerOpenURLButton:         HTMLButtonElement;
    private readonly qrCodeScannerRescanButton:          HTMLButtonElement;
    private readonly qrCodeScannerCancelButton:          HTMLButtonElement;

    private qrCodeScannerStream:                MediaStream | null          = null;
    private qrCodeScannerAnimationFrame:        number      | null          = null;
    private qrCodeScannerIsProcessing:          boolean                     = false;
    private qrCodeScannerLastText:              string      | null          = null;
    private qrCodeScannerLastURL:               URL         | null          = null;
    private qrCodeScannerTrustAnchor:           TrustAnchorPreview | null = null;
    private qrCodeScannerPreviewGeneration = 0;
    private qrCodeScannerTrustAnchorData: LoadedTrustAnchorData | null = null;
    private qrCodeScannerTrustAnchorAbort: AbortController | null = null;

    private currentChargeTransparencyRecord:    chargeTransparencyRecord.  IChargeTransparencyRecord   | null = null;
    private currentChargeTransparencyLiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink | null = null;
    private currentLiveLinkMeterValues:         chargeTransparencyRecord.  IChargeTransparencyRecord   | null = null;
    private currentPublicKeyLookup:             publicKeyInfo.             IPublicKeyLookup            | null = null;
    private currentSimpleURL:                   simpleURL.                 IURL                        | null = null;
    private currentGlobalError:                 chargyInterfaces.          ISessionCryptoResult        | null = null;

    private liveLinkRefreshTimer:               ReturnType<typeof setTimeout>                          | null   = null;
    private liveLinkRefreshGeneration:          number                                                          = 0;
    private readonly liveLinkSessionAllowedOrigins: Set<string>                                                 = new Set();
    private liveLinkTrustResolve:               ((decisions: Map<string, LiveLinkOriginChoice>) => void) | null = null;
    private liveLinkTrustDecisions:             Map<string, LiveLinkOriginChoice>                      | null   = null;
    private liveLinkTrustRowDiv:                HTMLDivElement                                         | null   = null;
    private liveLinkTrustContentDiv:            HTMLDivElement                                         | null   = null;

    private liveLinkPollContentDiv:             HTMLDivElement                                         | null   = null;
    private liveLinkPollResult:                 LiveLinkPollResult                                     | null   = null;
    private liveLinkPolling:                    boolean                                                         = false;
    private liveLinkRetry:                      (() => Promise<void>)                                  | null   = null;
    private liveLinkRequestController:          AbortController                                        | null   = null;
    private liveLinkNextAttemptAt:              Date                                                   | null   = null;
    private liveLinkLastSuccessfulFetch:        Date                                                   | null   = null;
    private liveLinkLastAppliedUpdate:          Date                                                   | null   = null;

    //#endregion

    constructor(versionsURL?:          string,
                showFeedbackSection?:  boolean,
                feedbackEMail?:        string[],
                feedbackHotline?:      string[],
                issueURL?:             string) {

        //#region Set parameters

        this.appContext                               = this.electron.getAppContext();
        this.transportAllowances                      = transportAllowancesOf(this.appContext);
        this.versionsURL                              = versionsURL         ?? "https://chargy.charging.cloud/apps/desktop/versions";
        this.showFeedbackSection                      = showFeedbackSection ?? false;
        this.defaultFeedbackEMail                     = feedbackEMail       ?? [];
        this.defaultFeedbackHotline                   = feedbackHotline     ?? [];
        this.defaultIssueURL                          = issueURL            ?? "";
        this.UILanguage                               = this.getInitialUILanguage();

        //#endregion

        //#region Say it when this run weakens a transport rule

        // A run with one of these switches on is a test bench, and whoever
        // opens the developer tools should be able to see that it is - the rule
        // it relaxes is otherwise invisible until a document happens to
        // exercise it. A packaged Chargy never has them on, so this stays quiet
        // where it matters.
        for (const warning of transportAllowanceWarnings(this.transportAllowances))
            console.warn(warning);

        //#endregion

        //#region Set up the GUI

        this.appDiv                                   = document.getElementById('app')                                      as HTMLDivElement;
        this.headlineDiv                              = document.getElementById('headline')                                 as HTMLDivElement;
        this.verifyframeDiv                           = document.getElementById('verifyframe')                              as HTMLDivElement;

        this.updateAvailableScreen                    = document.getElementById('updateAvailableScreen')                    as HTMLDivElement;
        this.chargingSessionScreenDiv                 = document.getElementById('chargingSessionScreen')                    as HTMLDivElement;
        this.invalidDataSetsScreenDiv                 = document.getElementById('invalidDataSetsScreen')                    as HTMLDivElement;
        this.detailedInfosDiv                         = document.getElementById('detailedInfos')                            as HTMLDivElement;
        this.inputDiv                                 = document.getElementById('input')                                    as HTMLDivElement;
        this.inputInfosDiv                            = document.getElementById('inputInfos')                               as HTMLDivElement;
        this.errorTextDiv                             = document.getElementById('errorText')                                as HTMLDivElement;

        this.applicationHashDiv                       = document.getElementById('applicationHash')                          as HTMLDivElement;
        this.applicationHashValueDiv                  = this.applicationHashDiv.querySelector(".value")                     as HTMLDivElement;

        this.feedbackDiv                              = document.getElementById('feedback')                                 as HTMLDivElement;
        this.feedbackMethodsDiv                       = this.feedbackDiv.       querySelector("#feedbackMethods")           as HTMLDivElement;
        this.showIssueTrackerButton                   = this.feedbackMethodsDiv.querySelector("#showIssueTracker")          as HTMLButtonElement;
        this.feedbackEMailAnchor                      = this.feedbackMethodsDiv.querySelector("#eMail")                     as HTMLAnchorElement;
        this.feedbackHotlineAnchor                    = this.feedbackMethodsDiv.querySelector("#hotline")                   as HTMLAnchorElement;

        this.aboutScreenDiv                           = document.getElementById('aboutScreen')                              as HTMLDivElement;
        this.verificationReportScreenDiv              = document.getElementById('verificationReportScreen')                 as HTMLDivElement;
        this.verificationReportButton                 = document.getElementById('verificationReportButton')                 as HTMLButtonElement;
        this.settingsScreenDiv                        = document.getElementById('settingsScreen')                           as HTMLDivElement;
        this.settingsMenuDiv                          = this.settingsScreenDiv.querySelector("#settingsMenu")               as HTMLDivElement;
        this.settingsTrustedOriginsDiv                = this.settingsScreenDiv.querySelector("#settingsTrustedOrigins")     as HTMLDivElement;
        this.settingsTrustedOriginsEntry              = this.settingsScreenDiv.querySelector("#settingsTrustedOriginsEntry") as HTMLButtonElement;
        this.settingsPrivacyDiv                       = this.settingsScreenDiv.querySelector("#settingsPrivacy")            as HTMLDivElement;
        this.settingsPrivacyEntry                     = this.settingsScreenDiv.querySelector("#settingsPrivacyEntry")       as HTMLButtonElement;
        this.privacyCheckForUpdatesInput              = this.settingsScreenDiv.querySelector("#privacyCheckForUpdates")     as HTMLInputElement;
        this.privacyLoadMapTilesInput                 = this.settingsScreenDiv.querySelector("#privacyLoadMapTiles")        as HTMLInputElement;
        this.privacySettings                          = this.loadPrivacySettings();
        this.trustedOriginsListDiv                    = this.settingsScreenDiv.querySelector("#trustedOriginsList")         as HTMLDivElement;
        this.noTrustedOriginsDiv                      = this.settingsScreenDiv.querySelector("#noTrustedOrigins")           as HTMLDivElement;
        this.trustRetentionEnabledInput               = this.settingsScreenDiv.querySelector("#trustRetentionEnabled")      as HTMLInputElement;
        this.trustRetentionMonthsInput                = this.settingsScreenDiv.querySelector("#trustRetentionMonths")       as HTMLInputElement;
        this.settingsTrustManagementDiv               = this.settingsScreenDiv.querySelector("#settingsTrustManagement")     as HTMLDivElement;
        this.trustManagement = new TrustManagement(this.settingsTrustManagementDiv, this.trustStore, bundledTrustedPublicKeys,
                                                  key => this.chargy.GetLocalizedMessage(key), () => this.UILanguage, this.transportAllowances,
                                                  async text => { this.trustManagement.hide(); await this.detectAndConvertContentFormat(text); },
                                                  async(record,chain)=>{
                                                      const ticket=await new POITrustService(this.trustStore,bundledTrustedPublicKeys).beginObservations(record.policyId);
                                                      if(ticket.scope.id!==record.id||ticket.generation!==record.generation)throw new Error('Stored version-history reference changed');
                                                      const head=record.state.heads[JSON.stringify(['live',chain])];if(head===undefined)throw new Error('No observed live head');
                                                      const points=record.state.points.filter(point=>point.kind==='live'&&point.chain===chain),originals:string[]=[];
                                                      let cursor=points.find(point=>point.digest===head.digest);const visited=new Set<string>();
                                                      while(cursor!==undefined&&!visited.has(cursor.digest)){visited.add(cursor.digest);originals.unshift(cursor.original);cursor=points.find(point=>point.digest===cursor?.previous);}
                                                      const state=restoreObservedLive(originals,record.liveEvidence[chain]??'null',record.policyId);state.expectedHistoryGeneration=record.generation;
                                                      this.trustManagement.hide();await this.detectAndConvertContentFormat(originals.at(-1)??'',{recoveredLive:state});
                                                  });
        window.addEventListener('chargy-poi-history-reset',()=>{++this.inputDetectionGeneration;this.clearRenderedChargeData();this.detailedInfosDiv.appendChild(document.createElement('p')).textContent=this.chargy.GetLocalizedMessage('poiObservedResetDone');});
        window.addEventListener('chargy-poi-policy-change',()=>{++this.inputDetectionGeneration;this.clearRenderedChargeData();this.detailedInfosDiv.appendChild(document.createElement('p')).textContent=this.chargy.GetLocalizedMessage('poiTransitionApplied');this.trustManagement.refresh();});
        window.addEventListener('chargy-poi-witness-change',()=>{++this.inputDetectionGeneration;this.clearRenderedChargeData();this.detailedInfosDiv.appendChild(document.createElement('p')).textContent=this.chargy.GetLocalizedMessage('poiWitnessChanged');this.trustManagement.refresh();});
        window.addEventListener('chargy-poi-observations-changed',()=>{
            // Keep independent original decoding: its new panel must check the committed journal.
            // Dropping that input could hide a concurrently supplied authenticated contradiction.
            this.stopLiveLinkRefresh();
            this.closeLiveLinkTrustDialog();
            this.sessionPOIPanel?.recheckAfterObservations();
            this.renderLiveLinkPollStatus();
            this.trustManagement.observationsChanged();
        });
        new MutationObserver(() => {
            if (this.chargingSessionScreenDiv.style.display === 'none') {
                this.sessionPOIPanel?.dispose(); this.sessionPOIPanel = null;
            }
        }).observe(this.chargingSessionScreenDiv, { attributes: true, attributeFilter: ['style'] });
        this.softwareInfosDiv                         = this.aboutScreenDiv.    querySelector("#softwareInfos")             as HTMLDivElement;
        this.openSourceLibsDiv                        = this.aboutScreenDiv.    querySelector("#openSourceLibs")            as HTMLDivElement;
        this.chargyCoreHashDiv                        = document.getElementById('chargyCoreHash')                          as HTMLDivElement;
        this.chargyCoreHashVersionSpan                = this.chargyCoreHashDiv.querySelector("#version")                    as HTMLSpanElement;
        this.chargyCoreHashValueDiv                   = this.chargyCoreHashDiv.querySelector(".value")                      as HTMLDivElement;

        this.languageButton                           = document.getElementById('languageButton')                           as HTMLButtonElement;
        this.languageMenuDiv                          = document.getElementById('languageMenu')                             as HTMLDivElement;
        this.languageFlagImage                        = document.getElementById('languageFlag')                             as HTMLImageElement;
        this.updateAvailableButton                    = document.getElementById('updateAvailableButton')                    as HTMLButtonElement;
        this.settingsButton                           = document.getElementById('settingsButton')                           as HTMLButtonElement;
        this.aboutButton                              = document.getElementById('aboutButton')                              as HTMLButtonElement;
        this.fullScreenButton                         = document.getElementById('fullScreenButton')                         as HTMLButtonElement;
        this.appQuitButton                            = document.getElementById('appQuitButton')                            as HTMLButtonElement;

        this.chargingTariffDetailsDiv                 = document.getElementById('chargingTariffDetails')                    as HTMLDivElement;
        this.chargingTariffDetailsLeftButton          = this.chargingTariffDetailsDiv.querySelector(".overlayLeftButton")   as HTMLButtonElement;
        this.chargingTariffDetailsLeftButton.onclick  = (): void => {
                                                            this.chargingTariffDetailsDiv.style.display = 'none';
                                                        }

        this.chargingPeriodDetailsDiv                 = document.getElementById('chargingPeriodDetails')                    as HTMLDivElement;
        this.chargingPeriodDetailsLeftButton          = this.chargingPeriodDetailsDiv.querySelector(".overlayLeftButton")   as HTMLButtonElement;
        this.chargingPeriodDetailsLeftButton.onclick  = (): void => {
                                                            this.chargingPeriodDetailsDiv.style.display = 'none';
                                                        }

        this.measurementsDetailsDiv                   = document.getElementById('measurementsDetails')                      as HTMLDivElement;
        this.measurementsDetailsLeftButton            = this.measurementsDetailsDiv.querySelector(".overlayLeftButton")     as HTMLButtonElement;
        this.measurementsDetailsLeftButton.onclick    = (): void => {
                                                            this.measurementsDetailsDiv.style.display = 'none';
                                                        }

        this.issueTrackerDiv                          = document.getElementById('issueTracker')                             as HTMLDivElement;
        this.issueTrackerText                         = this.issueTrackerDiv.   querySelector(".overlayText")               as HTMLDivElement;
        this.privacyStatement                         = this.issueTrackerDiv.   querySelector("#privacyStatement")          as HTMLDivElement;
        this.showPrivacyStatement                     = this.issueTrackerDiv.   querySelector("#showPrivacyStatement")      as HTMLButtonElement;
        this.privacyStatementAccepted                 = this.issueTrackerDiv.   querySelector("#privacyStatementAccepted")  as HTMLInputElement;
        this.sendIssueButton                          = this.issueTrackerDiv.   querySelector("#sendIssueButton")           as HTMLButtonElement;
        this.issueTrackerLeftButton                   = this.issueTrackerDiv.   querySelector(".overlayLeftButton")         as HTMLButtonElement;
        this.issueTrackerLeftButton.onclick           = (): void => {
                                                            this.issueTrackerDiv.style.display = 'none';
                                                        }

        this.pkiDetailsDiv                            = document.getElementById('pkiDetails')                               as HTMLDivElement;
        this.liveLinkTrustDialogDiv                   = document.getElementById('liveLinkTrustDialog')                     as HTMLDivElement;
        this.liveLinkTrustDocumentDiv                 = this.liveLinkTrustDialogDiv.querySelector("#liveLinkTrustDocument") as HTMLDivElement;
        this.liveLinkTrustOriginsDiv                  = this.liveLinkTrustDialogDiv.querySelector("#liveLinkTrustOrigins")  as HTMLDivElement;
        this.liveLinkTrustLeftButton                  = this.liveLinkTrustDialogDiv.querySelector(".overlayLeftButton")     as HTMLButtonElement;
        this.liveLinkTrustLeftButton.onclick          = (): void => { this.resolveLiveLinkTrust(); };
        this.pkiDetailsLeftButton                     = this.pkiDetailsDiv.querySelector(".overlayLeftButton")              as HTMLButtonElement;
        this.pkiDetailsLeftButton.onclick             = (): void => {
                                                            this.pkiDetailsDiv.style.display = 'none';
                                                        }

        this.fileInputButton                          = document.getElementById('fileInputButton')                          as HTMLButtonElement;
        this.qrScanButton                             = document.getElementById('qrScanButton')                             as HTMLButtonElement;
        this.pasteButton                              = document.getElementById('pasteButton')                              as HTMLButtonElement;

        this.qrCodeScannerDiv                         = document.getElementById('qrCodeScanner')                            as HTMLDivElement;
        this.qrCodeScannerVideo                       = this.qrCodeScannerDiv.querySelector("#qrCodeScannerVideo")          as HTMLVideoElement;
        this.qrCodeScannerCanvas                      = this.qrCodeScannerDiv.querySelector("#qrCodeScannerCanvas")         as HTMLCanvasElement;
        this.qrCodeScannerStatusDiv                   = this.qrCodeScannerDiv.querySelector("#qrCodeScannerStatus")         as HTMLDivElement;
        this.qrCodeScannerErrorDiv                    = this.qrCodeScannerDiv.querySelector(".headline .error")             as HTMLDivElement;
        this.qrCodeScannerResultDiv                   = this.qrCodeScannerDiv.querySelector("#qrCodeScannerResult")         as HTMLDivElement;
        this.qrCodeScannerResultText                  = this.qrCodeScannerDiv.querySelector("#qrCodeScannerResultText")     as HTMLPreElement;
        this.qrCodeScannerRawContentDiv               = this.qrCodeScannerDiv.querySelector("#qrCodeScannerRawContent")     as HTMLDivElement;
        this.qrCodeScannerTrustAnchorDiv              = this.qrCodeScannerDiv.querySelector("#qrCodeScannerTrustAnchorPreview") as HTMLDivElement;
        this.qrCodeScannerTrustAnchorActionsDiv       = this.qrCodeScannerDiv.querySelector("#qrCodeScannerTrustAnchorActions") as HTMLDivElement;
        this.qrCodeScannerURLActionsDiv               = this.qrCodeScannerDiv.querySelector("#qrCodeScannerURLActions")     as HTMLDivElement;
        this.qrCodeScannerOpenURLButton               = this.qrCodeScannerDiv.querySelector("#qrCodeScannerOpenURLButton")  as HTMLButtonElement;
        this.qrCodeScannerRescanButton                = this.qrCodeScannerDiv.querySelector("#qrCodeScannerRescanButton")   as HTMLButtonElement;
        this.qrCodeScannerCancelButton                = this.qrCodeScannerDiv.querySelector(".overlayLeftButton")           as HTMLButtonElement;

        this.inputButtonsDiv                          = document.getElementById('inputButtons')                             as HTMLDivElement;
        this.backButton                               = this.inputButtonsDiv.   querySelector("#backButton")                as HTMLButtonElement;

        this.exportButtonDiv                          = document.getElementById('exportButtonDiv')                          as HTMLDivElement;
        this.exportButton                             = this.exportButtonDiv.   querySelector("#exportButton")              as HTMLButtonElement;

        //#endregion

        //#region IPC

        this.appEdition                               = this.appContext.appEdition;
        this.copyright                                = this.appContext.copyright;

        this.commandLineArguments                     = this.appContext.commandLineArguments;
        this.packageJson                              = this.appContext.packageJson;
        this.i18n                                     = this.appContext.i18n;
        this.platform                                 = this.appContext.platform;

        //#endregion

        setDefaultPOIFetch(poiFetch);

        this.chargy                                   = new Chargy(
                                                            this.i18n,
                                                            [ this.UILanguage ]
                                                        );


        this.setUILanguage(this.UILanguage, false);
        this.setupLanguageSelector();


        //#region OnWindowResize

        window.onresize = (): void => {
            this.verifyframeDiv.style.maxHeight = (this.appDiv.clientHeight - this.headlineDiv.clientHeight).toString() + "px";
        }

        // Call it once on application start
        window.dispatchEvent(new Event("resize"));

        //#endregion

        //#region Set infos of the about section

        (this.softwareInfosDiv. querySelector("#appEdition")             as HTMLSpanElement).textContent = this.appEdition;
        (this.softwareInfosDiv. querySelector("#appVersion")             as HTMLSpanElement).textContent = this.packageJson.version;
        (this.softwareInfosDiv. querySelector("#copyright")              as HTMLSpanElement).textContent = this.copyright;

        const chargyCoreHashValue = sha512HexFromSubresourceIntegrity(__CHARGY_CORE_NPM_INTEGRITY__);
        this.chargyCoreHashVersionSpan.textContent = corePackageJson.version;
        this.chargyCoreHashValueDiv.textContent    = chargyCoreHashValue !== ""
                                                        ? formatHashValue(chargyCoreHashValue)
                                                        : this.chargy.GetLocalizedMessage("hashCannotBeCalculated");

        (this.openSourceLibsDiv.querySelector("#chargyVersion")          as HTMLSpanElement).textContent = this.packageJson.version;
        (this.openSourceLibsDiv.querySelector("#electronVersion")        as HTMLSpanElement).textContent = this.appContext.versions.electron ?? "";
        (this.openSourceLibsDiv.querySelector("#chromiumVersion")        as HTMLSpanElement).textContent = this.appContext.versions.chrome   ?? "";
        (this.openSourceLibsDiv.querySelector("#nodeVersion")            as HTMLSpanElement).textContent = this.appContext.versions.node     ?? "";
        (this.openSourceLibsDiv.querySelector("#opensslVersion")         as HTMLSpanElement).textContent = this.appContext.versions.openssl  ?? "";

        if (this.packageJson.devDependencies)
        {
            (this.openSourceLibsDiv.querySelector("#electronBuilder")        as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.devDependencies, "electron-builder");
            (this.openSourceLibsDiv.querySelector("#SASS")                   as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.devDependencies, "sass");
            (this.openSourceLibsDiv.querySelector("#typeScript")             as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.devDependencies, "typescript");
            (this.openSourceLibsDiv.querySelector("#webpack")                as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.devDependencies, "webpack");
        }

        if (this.packageJson.dependencies)
        {
            (this.openSourceLibsDiv.querySelector("#chargyGUI")              as HTMLSpanElement).textContent = guiPackageJson.version;
            (this.openSourceLibsDiv.querySelector("#chargyCore")             as HTMLSpanElement).textContent = corePackageJson.version;
            (this.openSourceLibsDiv.querySelector("#openChargingCloudTOTP")  as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "@open-charging-cloud/totp");
            (this.openSourceLibsDiv.querySelector("#openChargingCloudWWCPPOI") as HTMLSpanElement).textContent = dependencyVersion(guiPackageJson.dependencies,   "@open-charging-cloud/wwcp-poi");
            (this.openSourceLibsDiv.querySelector("#nobleCurves")            as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "@noble/curves");
            (this.openSourceLibsDiv.querySelector("#nobleHashes")            as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "@noble/hashes");
            (this.openSourceLibsDiv.querySelector("#noblePostQuantum")       as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "@noble/post-quantum");
            (this.openSourceLibsDiv.querySelector("#vanaheimrCOSE")          as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "@vanaheimr/cose");
            (this.openSourceLibsDiv.querySelector("#vanaheimrMetrologicalCBOR") as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "@vanaheimr/metrological-cbor");
            (this.openSourceLibsDiv.querySelector("#pdfjsdist")              as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "pdfjs-dist");
            (this.openSourceLibsDiv.querySelector("#seekBzip")               as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "seek-bzip");
            (this.openSourceLibsDiv.querySelector("#fileType")               as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "file-type");
            (this.openSourceLibsDiv.querySelector("#isURLSuperb")            as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "is-url-superb");
            (this.openSourceLibsDiv.querySelector("#jsQR")                   as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "jsqr");
            (this.openSourceLibsDiv.querySelector("#bufferLib")              as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "buffer");
            (this.openSourceLibsDiv.querySelector("#fontAwesome")            as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "@fortawesome/fontawesome-free");
            (this.openSourceLibsDiv.querySelector("#base32Decode")           as HTMLSpanElement).textContent = dependencyVersion(corePackageJson.dependencies, "base32-decode");
            (this.openSourceLibsDiv.querySelector("#safeStableStringify")    as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "safe-stable-stringify");
            (this.openSourceLibsDiv.querySelector("#leafletJS")              as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "leaflet");
            (this.openSourceLibsDiv.querySelector("#leafletAwesomeMarkers")  as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "leaflet.awesome-markers");
            (this.openSourceLibsDiv.querySelector("#decimalJS")              as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "decimal.js");
            (this.openSourceLibsDiv.querySelector("#chartJS")                as HTMLSpanElement).textContent = dependencyVersion(this.packageJson.dependencies, "chart.js");
        }

        //#endregion

        //#region Set infos of the feedback section

        this.UpdateFeedbackSection();

        //#endregion

        //#region The Issue tracker

        this.showPrivacyStatement.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            this.privacyStatement.style.display = "block";
            this.issueTrackerText.scrollTop = this.issueTrackerText.scrollHeight;
        }

        this.privacyStatementAccepted.onchange = (): void => {
            this.sendIssueButton.disabled  = !this.privacyStatementAccepted.checked;
        }

        this.sendIssueButton.onclick = (ev: MouseEvent): void => {

            ev.preventDefault();

            try
            {

                //#region Collect issue data...

                const newIssueForm = document.getElementById('newIssueForm') as HTMLFormElement;

                const queryRequired = (selector: string): Element => {

                    const element = newIssueForm.querySelector(selector);

                    if (element == null)
                        throw new Error("Missing issue form element: " + selector);

                    return element;

                };

                const queryInput = (selector: string): HTMLInputElement => {

                    const element = queryRequired(selector);

                    if (!(element instanceof HTMLInputElement))
                        throw new Error("Issue form element is not an input: " + selector);

                    return element;

                };

                const querySelect = (selector: string): HTMLSelectElement => {

                    const element = queryRequired(selector);

                    if (!(element instanceof HTMLSelectElement))
                        throw new Error("Issue form element is not a select: " + selector);

                    return element;

                };

                const queryTextArea = (selector: string): HTMLTextAreaElement => {

                    const element = queryRequired(selector);

                    if (!(element instanceof HTMLTextAreaElement))
                        throw new Error("Issue form element is not a textarea: " + selector);

                    return element;

                };

                const packageJson = this.packageJson as { version?: unknown };
                const data: chargyInterfaces.IssueReportPayload = {
                    timestamp:                  new Date().toISOString(),
                    chargyVersion:              typeof packageJson.version === "string" ? packageJson.version : "",
                    platform:                   this.appContext.platform,
                    invalidCTR:                 queryInput("#invalidCTR").checked,
                    InvalidStationData:         queryInput("#InvalidStationData").checked,
                    invalidSignatures:          queryInput("#invalidSignatures").checked,
                    invalidCertificates:        queryInput("#invalidCertificates").checked,
                    transparencenySoftwareBug:  queryInput("#transparencenySoftwareBug").checked,
                    DSGVO:                      queryInput("#DSGVO").checked,
                    BITV:                       queryInput("#BITV").checked,
                    description:                queryTextArea("#issueDescription").value,
                    name:                       queryInput("#issueName").value,
                    phone:                      queryInput("#issuePhone").value,
                    eMail:                      queryInput("#issueEMail").value
                };

                if (querySelect("#includeCTR").value == "yes")
                {
                    try
                    {

                        const ctr = this.getChargeTransparencyRecordExportJSON();

                        if (ctr !== "{}")
                            data["chargeTransparencyRecord"] = ctr;

                    }
                    catch
                    {
                        // Optional diagnostic attachment; the issue report itself can still be sent.
                    }
                }

                //#endregion

                //#region Send issue to API

                const sendIssue = new XMLHttpRequest();

                sendIssue.open("SUBMIT",
                               this.defaultIssueURL,
                               true);
                sendIssue.setRequestHeader('Content-type', 'application/json');

                sendIssue.onreadystatechange = (): void => {

                    // 0 UNSENT | 1 OPENED | 2 HEADERS_RECEIVED | 3 LOADING | 4 DONE
                    if (sendIssue.readyState == 4) {

                        if (sendIssue.status == 201) { // HTTP 201 - Created
                            (document.getElementById('issueTracker') as HTMLDivElement).style.display  = 'none';
                            //ToDo: Show thank you for your issue!
                        }

                        else
                        {
                            alert(this.chargy.GetLocalizedMessage("issueSubmitFailed"));
                        }

                    }

                }

                sendIssue.send(JSON.stringify(data));

                //#endregion

            }
            catch (exception)
            {
                alert(this.chargy.GetLocalizedMessage("issueSubmitFailed") + ": " + (exception instanceof Error ? exception.message : String(exception)));
            }

        }

        //#endregion


        //#region Calculate application hash

        this.electron.calculateApplicationHash()
            .then(applicationHash => {
                if (applicationHash !== "")
                {
                    this.applicationHash                          = applicationHash;
                    this.applicationHashValueDiv.textContent      = formatHashValue(applicationHash);
                }
                else
                    this.applicationHashValueDiv.textContent      = this.chargy.GetLocalizedMessage("hashCannotBeCalculated");
            })
            .catch((error: unknown) => {
                this.applicationHashValueDiv.style.fontStyle      = "italic";
                this.applicationHashValueDiv.textContent          = error instanceof Error ? error.message : String(error);
            });

        //#endregion

        //#region Get list of Chargy versions (opt-in via privacy settings)

        this.startUpdateCheck = (): void => {

        if (this.versionCheckRequested || this.versionsURL === "")
            return;

        this.versionCheckRequested = true;

        const GetListOfVersions = new XMLHttpRequest();
        GetListOfVersions.open("GET",
                               this.versionsURL,
                               true);
        GetListOfVersions.setRequestHeader('Accept', 'application/json');

        GetListOfVersions.onerror = function(): void {
            //console.error('Network error');
        };

        GetListOfVersions.onreadystatechange = (): void => {

            // 0 UNSENT | 1 OPENED | 2 HEADERS_RECEIVED | 3 LOADING | 4 DONE
            if (GetListOfVersions.readyState === XMLHttpRequest.DONE) {
                switch (GetListOfVersions.status)
                {

                    case 200: // HTTP 200 - OK
                        try
                        {

                            const versionsDiv = this.updateAvailableScreen.querySelector("#versions");
                            if (versionsDiv instanceof HTMLDivElement)
                            {

                                try
                                {
                                    this.currentAppInfos = JSON.parse(GetListOfVersions.responseText) as AppVersions;
                                }
                                catch (exception)
                                {
                                    console.log(exception);
                                }

                                if (this.currentAppInfos !== null)
                                {

                                    const appVersion = typeof this.packageJson.version === "string"
                                        ? this.packageJson.version
                                        : "0.0.0";
                                    const [thisMajor = "0", thisMinor = "0", thisPatch = "0"] = appVersion.split('.');

                                    for (const version of this.currentAppInfos.versions)
                                    {

                                        const remoteVersion = version.version.split('.');
                                        const [remoteMajor = "0", remoteMinor = "0", remotePatch = "0"] = remoteVersion;

                                        //#region Find current version package

                                        if (remoteMajor == thisMajor &&
                                            remoteMinor == thisMinor &&
                                            remotePatch == thisPatch)
                                        {

                                            this.currentVersionInfos = version;

                                            if (this.currentVersionInfos.packages.length > 0)
                                            {
                                                for (const _package of this.currentVersionInfos.packages)
                                                {
                                                    if (_package.isInstaller == null &&
                                                       (_package.platform === this.platform ||
                                                       (_package.platforms != null && Array.isArray(_package.platforms) && _package.platforms.includes(this.platform))))
                                                    {
                                                        this.currentPackage = _package;
                                                    }
                                                }
                                            }

                                        }

                                        //#endregion

                                        //#region Find newer/updated version

                                        else if (remoteMajor >  thisMajor ||
                                                (remoteMajor >= thisMajor && remoteMinor >  thisMinor) ||
                                                (remoteMajor >= thisMajor && remoteMinor >= thisMinor && remotePatch > thisPatch))
                                        {

                                            this.updateAvailableButton.style.display = "block";

                                            const versionDiv = versionsDiv.appendChild(document.createElement('div'));
                                            versionDiv.className = "version";

                                            const headlineDiv = versionDiv.appendChild(document.createElement('div'));
                                            headlineDiv.className = "headline";

                                            const versionnumberDiv = headlineDiv.appendChild(document.createElement('div'));
                                            versionnumberDiv.className   = "versionnumber";
                                            versionnumberDiv.textContent = this.chargy.GetLocalizedMessage("updateVersionLabel") + " " + version.version;

                                            const releaseDateDiv = headlineDiv.appendChild(document.createElement('div'));
                                            releaseDateDiv.className   = "releaseDate";
                                            const parsedReleaseDate    = chargyLib.parseUTC(version.releaseDate);
                                            releaseDateDiv.textContent = Number.isFinite(parsedReleaseDate.getTime())
                                                                             ? new Intl.DateTimeFormat(this.UILanguage, { dateStyle: "medium" }).format(parsedReleaseDate)
                                                                             : "Invalid date";

                                            const descriptionDiv = versionDiv.appendChild(document.createElement('div'));
                                            descriptionDiv.className   = "description";
                                            descriptionDiv.textContent = getTextFromMultilanguageText(version.description, this.UILanguage);

                                            const tagsDiv = versionDiv.appendChild(document.createElement('div'));
                                            tagsDiv.className = "tags";

                                            for (const tag of version.tags)
                                            {
                                                const tagDiv = tagsDiv.appendChild(document.createElement('div'));
                                                tagDiv.className   = "tag";
                                                tagDiv.textContent = tag;
                                            }

                                            const packagesDiv = versionDiv.appendChild(document.createElement('div'));
                                            packagesDiv.className = "packages";

                                            for (const versionpackage of version.packages)
                                            {

                                                const packageDiv = packagesDiv.appendChild(document.createElement('div'));
                                                packageDiv.className = "package";

                                                const nameDiv = packageDiv.appendChild(document.createElement('div'));
                                                nameDiv.className   = "name";
                                                nameDiv.textContent = versionpackage.name;

                                                if (chargyLib.isI18NString(versionpackage.description))
                                                {
                                                    const descriptionDiv = packageDiv.appendChild(document.createElement('div'));
                                                    descriptionDiv.className   = "description";
                                                    descriptionDiv.textContent = versionpackage.description[this.UILanguage] ?? "";
                                                }

                                                if (versionpackage.additionalInfo !== undefined)
                                                {
                                                    const additionalInfoDiv = packageDiv.appendChild(document.createElement('div'));
                                                    additionalInfoDiv.className   = "additionalInfo";
                                                    additionalInfoDiv.textContent = (versionpackage.additionalInfo as Record<string, string>)[this.UILanguage] ?? "";
                                                }


                                                const cryptoHashesDiv = packageDiv.appendChild(document.createElement('div'));
                                                cryptoHashesDiv.className = "cryptoHashes";

                                                const cryptoHashes = versionpackage.cryptoHashes as Record<string, string>;

                                                for (const cryptoHash in cryptoHashes)
                                                {

                                                    const cryptoHashDiv = cryptoHashesDiv.appendChild(document.createElement('div'));
                                                    cryptoHashDiv.className = "cryptoHash";

                                                    const cryptoHashNameDiv = cryptoHashDiv.appendChild(document.createElement('div'));
                                                    cryptoHashNameDiv.className   = "name";
                                                    cryptoHashNameDiv.textContent = cryptoHash;

                                                    let value = cryptoHashes[cryptoHash]?.replace(/\s+/g, '') ?? "";

                                                    if (value.startsWith("0x"))
                                                        value = value.substring(2);

                                                    const cryptoHashValueDiv = cryptoHashDiv.appendChild(document.createElement('div'));
                                                    cryptoHashValueDiv.className   = "value";
                                                    cryptoHashValueDiv.textContent = formatHashValue(value);

                                                }


                                                const signaturesTextDiv = packageDiv.appendChild(document.createElement('div'));
                                                signaturesTextDiv.className   = "signaturesText";
                                                signaturesTextDiv.textContent = this.chargy.GetLocalizedMessage("updateSignaturesText");

                                                const signaturesDiv = packageDiv.appendChild(document.createElement('div'));
                                                signaturesDiv.className = "signatures";

                                                for (const signature of versionpackage.signatures ?? [])
                                                {

                                                    const signatureDiv = signaturesDiv.appendChild(document.createElement('div'));
                                                    signatureDiv.className = "signature";

                                                    const signatureCheckDiv = signatureDiv.appendChild(document.createElement('div'));
                                                    signatureCheckDiv.className = "signatureCheck";
                                                    setIcon(signatureCheckDiv, "fas fa-question-circle fa-question-circle-orange");

                                                    const authorDiv = signatureDiv.appendChild(document.createElement('div'));
                                                    authorDiv.className   = "signer";
                                                    authorDiv.textContent = signature.signer;

                                                }

                                                if (Object.keys(versionpackage.downloadURLs).length > 0)
                                                {

                                                    const downloadURLsTextDiv = packageDiv.appendChild(document.createElement('div'));
                                                    downloadURLsTextDiv.className   = "downloadURLsText";
                                                    downloadURLsTextDiv.textContent = this.chargy.GetLocalizedMessage("updateDownloadURLsText");

                                                    const downloadURLsDiv = packageDiv.appendChild(document.createElement('div'));
                                                    downloadURLsDiv.className = "downloadURLs";

                                                    for (const downloadURLName in versionpackage.downloadURLs)
                                                    {
                                                        const downloadURLDiv = downloadURLsDiv.appendChild(document.createElement('div'));
                                                        downloadURLDiv.className = "downloadURL";

                                                        const downloadURLAnchor = downloadURLDiv.appendChild(document.createElement('a'));
                                                        downloadURLAnchor.href = "#";
                                                        downloadURLAnchor.title = versionpackage.downloadURLs[downloadURLName] ?? "";
                                                        downloadURLAnchor.dataset["externalUrl"] = versionpackage.downloadURLs[downloadURLName];
                                                        setIconAndText(downloadURLAnchor, "fas fa-globe", downloadURLName, "");
                                                        downloadURLAnchor.onclick = (ev: MouseEvent): void => {
                                                            ev.preventDefault();
                                                            const link = downloadURLAnchor.dataset["externalUrl"];
                                                            if (link?.startsWith("https://") === true)
                                                                void this.electron.openExternal(link);
                                                        };
                                                    }

                                                }

                                            }

                                        }

                                        //#endregion

                                    }
                                }

                            }

                        }
                        catch (_exception)
                        {
                            // Just do nothing!
                        }
                    break;

                    case 401: // HTTP 401 - Unauthorized
                        {
                            // Just do nothing!
                        }
                    break;

                }
            }

        }

        GetListOfVersions.send();

        };

        if (this.privacySettings.checkForUpdatesOnStart && !this.appContext.noGUI)
            this.startUpdateCheck();

        //#endregion

        //#region Verify application signatures




        //#endregion


        //#region Handle the 'Update available'-button

        this.updateAvailableButton.onclick = (): void => {
            this.updateAvailableScreen.style.display     = "block";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = "none";
            this.aboutScreenDiv.style.display            = "none";
            this.settingsScreenDiv.style.display         = "none";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.capturedReportInputs                    = null;
            this.inputButtonsDiv.style.display           = "block";
            this.exportButtonDiv.style.display           = "none";
        }

        //#endregion

        //#region Handle the 'Settings'-button

        this.settingsButton.onclick = (): void => {

            this.stopLiveLinkRefresh();
            this.showSettingsMenu();

            this.updateAvailableScreen.style.display     = "none";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = "none";
            this.aboutScreenDiv.style.display            = "none";
            this.settingsScreenDiv.style.display         = "block";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.capturedReportInputs                    = null;
            this.inputButtonsDiv.style.display           = "block";
            this.exportButtonDiv.style.display           = "none";

        };

        this.settingsTrustedOriginsEntry.onclick = (): void => {
            this.refreshTrustedOriginsList();
            this.settingsMenuDiv.style.display           = "none";
            this.settingsPrivacyDiv.style.display        = "none";
            this.settingsTrustedOriginsDiv.style.display = "block";
        };

        this.settingsPrivacyEntry.onclick = (): void => {
            this.refreshPrivacySettingsUI();
            this.settingsMenuDiv.style.display           = "none";
            this.settingsTrustedOriginsDiv.style.display = "none";
            this.settingsPrivacyDiv.style.display        = "block";
        };

        this.privacyCheckForUpdatesInput.onchange = (): void => {
            this.privacySettings = {
                ...this.privacySettings,
                checkForUpdatesOnStart: this.privacyCheckForUpdatesInput.checked
            };
            this.savePrivacySettings(this.privacySettings);
            if (this.privacySettings.checkForUpdatesOnStart && !this.appContext.noGUI)
                this.startUpdateCheck();
        };

        this.privacyLoadMapTilesInput.onchange = (): void => {
            this.privacySettings = {
                ...this.privacySettings,
                loadExternalMapTiles: this.privacyLoadMapTilesInput.checked
            };
            this.savePrivacySettings(this.privacySettings);
            this.applyMapTileLayerSetting(this.privacySettings.loadExternalMapTiles);
        };

        (document.getElementById("settingsTrustManagementEntry") as HTMLButtonElement).onclick = (): void => {
            this.settingsMenuDiv.style.display = "none";
            this.settingsTrustedOriginsDiv.style.display = "none";
            this.trustManagement.open();
        };

        // How long decisions are kept. Turning retention on prunes on the very
        // next load, so entries older than the chosen span disappear right
        // away - which is the point, not an accident: the setting says what
        // may still exist, not only what may be newly written.
        this.trustRetentionEnabledInput.onchange = (): void => {

            const store = this.loadTrustedOrigins();

            store.retentionMonths = this.trustRetentionEnabledInput.checked
                                        ? sanitizeRetentionMonths(this.trustRetentionMonthsInput.valueAsNumber)
                                        : null;

            this.saveTrustedOrigins(store);
            this.refreshTrustedOriginsList();

        };

        this.trustRetentionMonthsInput.onchange = (): void => {

            const store = this.loadTrustedOrigins();

            if (store.retentionMonths !== null)
            {
                store.retentionMonths = sanitizeRetentionMonths(this.trustRetentionMonthsInput.valueAsNumber);
                this.saveTrustedOrigins(store);
            }

            this.refreshTrustedOriginsList();

        };

        //#endregion

        //#region Handle the 'About'-button

        this.aboutButton.onclick = async (): Promise<void> => {

            this.updateAvailableScreen.style.display     = "none";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = "none";
            this.aboutScreenDiv.style.display            = "block";
            this.settingsScreenDiv.style.display         = "none";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.capturedReportInputs                    = null;
            this.inputButtonsDiv.style.display           = "block";
            this.exportButtonDiv.style.display           = "none";

            //#region Check application hash signatures, when given...

            if (this.currentAppInfos     != null &&
                this.currentVersionInfos != null &&
                this.currentPackage      != null &&
                this.applicationHash     != "")
            {

                const sigHeadDiv = this.applicationHashDiv.children[2];

                if (sigHeadDiv != null)
                {

                    // Bad hash value
                    if ((this.currentPackage.cryptoHashes.SHA512 ?? this.currentPackage.cryptoHashes.sha512 ?? "").replace("0x", "") !== this.applicationHash)
                        setIconAndText(sigHeadDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("invalidHashValue"));

                    // At least the same hash value...
                    else
                    {

                        if (this.currentPackage.signatures == null || this.currentPackage.signatures.length == 0)
                        {
                            setIconAndText(sigHeadDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("validHashValue"));
                        }

                        // Some crypto signatures found...
                        else
                        {

                            sigHeadDiv.textContent = this.chargy.GetLocalizedMessage("confirmedBy");

                            const signaturesDiv = this.applicationHashDiv.children[3];

                            if (signaturesDiv != null)
                            {
                                clearElement(signaturesDiv);
                                for (const signature of this.currentPackage.signatures)
                                {

                                    const signatureDiv = signaturesDiv.appendChild(document.createElement('div'));

                                    const checkResult = await this.checkApplicationHashSignature(this.currentAppInfos,
                                                                                                 this.currentVersionInfos,
                                                                                                 this.currentPackage,
                                                                                                 signature);
                                    setIconAndText(signatureDiv,
                                                   checkResult.valid ? "fas fa-check-circle" : "fas fa-times-circle",
                                                   checkResult.label,
                                                   "");

                                }
                            }

                        }

                    }

                }

            }

            //#endregion

        }

        //#endregion

        //#region Handle the 'Full Screen'-button

        this.fullScreenButton.onclick = (): void => {
            if (document.fullscreenElement)
            {
                this.measurementsDetailsDiv.classList.remove("fullScreen");
                chargyLib.closeFullscreen();
                setIcon(this.fullScreenButton, "fas fa-expand");
                this.updateFullScreenButtonAccessibility(false);
            }
            else
            {
                this.measurementsDetailsDiv.classList.add("fullScreen");
                chargyLib.openFullscreen();
                setIcon(this.fullScreenButton, "fas fa-compress");
                this.updateFullScreenButtonAccessibility(true);
            }
        }

        //#endregion

        //#region Handle the 'App Quit'-button

        this.appQuitButton.onclick = (): void => {
            window.close();
        }

        //#endregion


        //#region Handle the 'back'-button

        this.backButton.onclick  = (): void => {

            if (this.settingsScreenDiv.style.display === "block" && this.settingsTrustManagementDiv.hidden === false)
            {
                if (!this.trustManagement.back())
                    this.showSettingsMenu();
                return;
            }

            // One level back within the settings screen, not out of it: from
            // the trusted origins sub-page to the settings menu.
            if (this.settingsScreenDiv.style.display        === "block" &&
                (this.settingsTrustedOriginsDiv.style.display === "block" ||
                 this.settingsPrivacyDiv.style.display        === "block"))
            {
                this.showSettingsMenu();
                return;
            }

            // A report created here belongs to the record on the screen before
            // it. One opened from a file has no such screen.
            const reportSource = this.currentVerificationReport?.source ?? null;
            if (reportSource !== null)
            {
                this.returnToReportedRecord(reportSource);
                return;
            }

            this.updateAvailableScreen.style.display     = "none";
            this.inputDiv.style.flexDirection            = "";
            this.inputInfosDiv.style.display             = 'flex';
            this.aboutScreenDiv.style.display            = "none";
            this.settingsScreenDiv.style.display         = "none";
            this.chargingSessionScreenDiv.style.display  = "none";
            this.invalidDataSetsScreenDiv.style.display  = "none";
            this.hideVerificationReport();
            this.capturedReportInputs                    = null;
            this.inputButtonsDiv.style.display           = "none";
            this.exportButtonDiv.style.display           = "none";
            this.fileInput.value                         = "";
            this.clearChargingSessionOutput(true);
            this.currentChargeTransparencyRecord         = null;
            this.currentChargeTransparencyLiveLink       = null;
            this.currentLiveLinkMeterValues              = null;
            this.currentPublicKeyLookup                  = null;
            this.currentSimpleURL                        = null;
            this.currentGlobalError                      = null;
            this.stopLiveLinkRefresh();

        }

        //#endregion

        //#region Handle the 'export'-button

        this.exportButton.onclick  = async (): Promise<void> => {

            try
            {

                const path = await this.electron.showSaveDialog();

                if (path != null)
                    await this.electron.writeTextFile(
                              path,
                              this.getChargeTransparencyRecordExportJSON()
                          );

            }
            catch(exception)
            {
                alert(this.chargy.GetLocalizedMessage("exportFailed") + String(exception));
            }

        }

        //#endregion

        //#region Handle the 'verification report'-button

        this.verificationReportButton.onclick = (): void => { void this.createAndShowVerificationReport(); };

        //#endregion


        //#region Modify external links to be opened in the external web browser

        const linkButtons  = document.getElementsByClassName('linkButton') as HTMLCollectionOf<HTMLButtonElement>;

        for (const linkButton of linkButtons) {
            linkButton.onclick = (ev: MouseEvent): void => {
                ev.preventDefault();
                const link = linkButton.getAttribute("data-external-url") ?? linkButton.getAttribute("href") ?? "";
                if (link.startsWith("https://"))
                    void this.electron.openExternal(link);
            }
        }

        const externalLinks = document.querySelectorAll<HTMLElement>('[data-external-url]');

        for (const externalLink of externalLinks) {
            externalLink.onclick = (ev: MouseEvent): void => {
                ev.preventDefault();
                const link = externalLink.getAttribute("data-external-url") ?? "";
                if (link.startsWith("https://"))
                    void this.electron.openExternal(link);
            }
        }

        const protocolLinks = document.querySelectorAll<HTMLAnchorElement>('a[href^="https://"], a[href^="mailto:"], a[href^="tel:"]');

        for (const protocolLink of protocolLinks) {
            protocolLink.onclick = (ev: MouseEvent): void => {
                ev.preventDefault();
                void this.electron.openExternal(protocolLink.href);
            }
        }

        //#endregion


        //#region Handle the 'fileInput'-button

        this.fileInput  = document.getElementById('fileInput')  as HTMLInputElement;
        this.fileInputButton.onclick = (): void => {
            this.fileInput.value = '';
            this.fileInput.click();
        }

        this.fileInput.onchange = (ev: Event): void => {

            const input = ev.target as HTMLInputElement | null;
            const files = input?.files;

            if (files != null)
                void this.readFilesFromDisk(files);

        }

        //#endregion

        //#region Handle Drag'n'Drop of charge transparency files

        this.inputDiv.addEventListener('dragenter', (event: DragEvent) => {
            event.preventDefault();
            (event.currentTarget as HTMLDivElement).classList.add('over');
        }, false);

        this.inputDiv.addEventListener('dragover',  (event: DragEvent) => {
            event.stopPropagation();
            event.preventDefault();
            if (event.dataTransfer != null)
                event.dataTransfer.dropEffect = 'copy';
            (event.currentTarget as HTMLDivElement).classList.add('over');
        }, false);

        this.inputDiv.addEventListener('dragleave', (event: DragEvent) => {
            (event.currentTarget as HTMLDivElement).classList.remove('over');
        }, false);

        this.inputDiv.addEventListener('drop',      (event: DragEvent) => {
            event.stopPropagation();
            event.preventDefault();
            (event.currentTarget as HTMLDivElement).classList.remove('over');
            if (event.dataTransfer?.files != null)
                void this.readFilesFromDisk(event.dataTransfer.files);
        }, false);

        //#endregion

        //#region Handle the 'paste'-button

        this.pasteButton.onclick = async (): Promise<void> => {
            await this.readClipboard();
        }

        //#endregion

        //#region Handle clipboard paste (Ctrl+V / Cmd+V) when not typing in an input

        const isEditableTarget = (target: EventTarget | null): boolean => {
            if (!(target instanceof HTMLElement))
                return false;
            return target.isContentEditable ||
                   target instanceof HTMLInputElement ||
                   target instanceof HTMLTextAreaElement ||
                   target instanceof HTMLSelectElement;
        };

        window.addEventListener('keydown', (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                if (this.closeTopmostDialogOrMenu())
                    event.preventDefault();
                return;
            }
            if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'v') {
                if (isEditableTarget(event.target) || isEditableTarget(document.activeElement))
                    return;
                event.preventDefault();
                void this.readClipboard();
            }
        });

        this.electron.on('receiveReadClipboard', () => {
            if (!isEditableTarget(document.activeElement))
                void this.readClipboard();
        });

        //#endregion

        //#region Handle 'Open file'-events...

        // e.g. on Mac OS X - when app is running
        this.electron.on('receiveFileToOpen', (filename:string) => {
            void this.readFileFromDisk(filename);
        });

        this.electron.on('receiveFilesToOpen', (filenames:string[]) => {
            void this.readFilesFromDisk(filenames);
        });

        this.electron.on('receiveHttpRequest', (request: ChargyHttpRequest) => {
            void this.handleHttpRequest(request);
        });

        //#endregion

        //#region Check command line parameters and 'Open this file with...'-events...

        // File to open on Mac OS X
        const filename = this.appContext.fileToOpen;
        if (filename !== "")
            void this.readFileFromDisk(filename);

        // Open files parsed by the main process CLI parser
        const cliFiles = this.appContext.cliFiles ??
                         this.commandLineArguments.filter(parameter => !parameter.startsWith('-'));

        if (cliFiles.length > 0)
            queueMicrotask(() => {
                void this.readFilesFromDisk(cliFiles);
            });

        //#endregion

        //#region Handle the 'qrScan'-button

        this.qrScanButton.onclick = async (ev: MouseEvent): Promise<void> => {
            ev.preventDefault();
            await this.openQRCodeScanner();
        }

        this.qrCodeScannerCancelButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            this.closeQRCodeScanner();
        }

        this.qrCodeScannerRescanButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            this.resumeQRCodeScanner();
        }

        this.qrCodeScannerOpenURLButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();

            if (this.qrCodeScannerLastURL != null)
            {
                window.open(this.qrCodeScannerLastURL.href, "_blank", "noopener");
                this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("urlWasOpened"));
            }
        }

        void this.updateQRCodeScannerAvailability();
        navigator.mediaDevices.addEventListener("devicechange", () => { void this.updateQRCodeScannerAvailability(); });

        //#endregion

        this.map   = L.map(document.getElementById('map') as HTMLElement);

        const mapBoxStartGeoCoordinates = this.appContext.mapbox.startGeoCoordinates;
        const mapBoxStartMapZoom        = this.appContext.mapbox.startMapZoom;

        this.map.setView(mapBoxStartGeoCoordinates, mapBoxStartMapZoom);
        this.applyMapTileLayerSetting(this.privacySettings.loadExternalMapTiles);

    }


    //#region UI language handling

    private getInitialUILanguage(): SupportedLanguage {

        // On the command line there is no window whose language anyone could
        // have chosen, and --lang is what they said instead. Everything the
        // renderer produces there is printed by the CLI, so it speaks the CLI's
        // language rather than the machine's - otherwise one line of the same
        // output would answer in a different language than the next.
        if (this.appContext.noGUI && this.isSupportedLanguage(this.appContext.cliLanguage))
            return this.appContext.cliLanguage;

        const storedLanguage = localStorage.getItem("ChargyUILanguage");

        if (this.isSupportedLanguage(storedLanguage))
            return storedLanguage;

        const browserLanguages = [
            navigator.language,
            ...(navigator.languages)
        ].map(language => language.toLowerCase());

        for (const supportedLanguage of supportedLanguages)
            if (browserLanguages.includes(supportedLanguage))
                return supportedLanguage;

        for (const supportedLanguage of supportedLanguages)
            if (browserLanguages.some(language => language.startsWith(supportedLanguage + "-")))
                return supportedLanguage;

        return "en";

    }

    private updateFullScreenButtonAccessibility(isFullScreen: boolean): void {
        const label = this.chargy.GetLocalizedMessage(isFullScreen ? "fullScreenExitTitle" : "fullScreenEnterTitle");
        this.fullScreenButton.title = label;
        this.fullScreenButton.setAttribute("aria-label", label);
        this.fullScreenButton.setAttribute("aria-pressed", isFullScreen ? "true" : "false");
    }

    private closeTopmostDialogOrMenu(): boolean {
        if (this.languageMenuDiv.classList.contains("open")) {
            this.languageMenuDiv.classList.remove("open");
            this.languageButton.setAttribute("aria-expanded", "false");
            this.languageButton.focus();
            return true;
        }
        if (this.liveLinkTrustDialogDiv.style.display === "block") {
            this.resolveLiveLinkTrust();
            return true;
        }
        if (this.qrCodeScannerDiv.style.display === "block") {
            this.closeQRCodeScanner();
            return true;
        }
        for (const overlay of [
            this.pkiDetailsDiv,
            this.measurementsDetailsDiv,
            this.chargingPeriodDetailsDiv,
            this.chargingTariffDetailsDiv,
            this.issueTrackerDiv
        ]) {
            if (overlay.style.display === "block") {
                overlay.style.display = "none";
                return true;
            }
        }
        return false;
    }

    private isSupportedLanguage(language: string|null|undefined): language is SupportedLanguage {

        return supportedLanguages.includes(language as SupportedLanguage);

    }

    private getSessionWarnings(chargingSession: chargeTransparencyRecord.IChargingSession): SessionWarning[] {

        const warnings: SessionWarning[] = [];

        if (chargingSession.verificationResult?.warnings)
            warnings.push(...chargingSession.verificationResult.warnings.map(warning => ({
                ...warning,
                source: this.chargy.GetLocalizedMessage("sessionValidationLabel")
            })));

        if (chargingSession.ctr?.warnings &&
            chargingSession.ctr.warnings.length > 0)
            //chargingSession.verificationResult?.status === chargyInterfaces.SessionVerificationResult.InplausibleMeasurement)
        {
            warnings.push(...chargingSession.ctr.warnings.map(warning => ({
                ...warning,
                source: this.chargy.GetLocalizedMessage("chargeTransparencyRecordLabel")
            })));
        }

        for (const measurement of chargingSession.measurements ?? []) {

            if (measurement.verificationResult?.warnings)
                warnings.push(...measurement.verificationResult.warnings.map(warning => ({
                    ...warning,
                    source: measurement.name
                })));

            for (const measurementValue of measurement.values) {

                if (measurementValue.warnings)
                    warnings.push(...measurementValue.warnings.map(warning => ({
                        ...warning,
                        source: measurementValue.timestamp
                    })));

                if (measurementValue.result?.warnings)
                    warnings.push(...measurementValue.result.warnings.map(warning => ({
                        ...warning,
                        source: measurementValue.timestamp
                    })));

            }

        }

        return warnings;

    }

    private hasSessionWarnings(chargingSession: chargeTransparencyRecord.IChargingSession): boolean {
        return this.getSessionWarnings(chargingSession).length > 0;
    }

    private isWarningSession(chargingSession: chargeTransparencyRecord.IChargingSession): boolean {
        return chargingSession.verificationResult?.status === chargyInterfaces.SessionVerificationResult.InplausibleMeasurement ||
               this.hasSessionWarnings(chargingSession);
    }

    private setupLanguageSelector(): void {

        this.languageButton.onclick = (ev: MouseEvent): void => {
            ev.preventDefault();
            ev.stopPropagation();

            const isOpen = this.languageMenuDiv.classList.toggle("open");
            this.languageButton.setAttribute("aria-expanded", isOpen ? "true" : "false");
        };

        for (const languageMenuButton of Array.from(this.languageMenuDiv.querySelectorAll<HTMLButtonElement>("button[data-language]")))
        {
            languageMenuButton.onclick = (ev: MouseEvent): void => {
                ev.preventDefault();
                ev.stopPropagation();

                const language = languageMenuButton.dataset["language"];
                if (this.isSupportedLanguage(language))
                    this.setUILanguage(language);
            };
        }

        document.addEventListener("click", () => {
            this.languageMenuDiv.classList.remove("open");
            this.languageButton.setAttribute("aria-expanded", "false");
        });

    }

    private setUILanguage(language: SupportedLanguage,
                          persist:  boolean = true): void {

        this.UILanguage = language;
        this.chargy.SetUILanguages([ language ]);
        chargyLib.setUILocale(language);

        if (persist)
            localStorage.setItem("ChargyUILanguage", language);

        this.applyTranslations();
        this.rerenderCurrentView();

    }

    private applyTranslations(): void {

        document.documentElement.lang = this.UILanguage;

        for (const element of Array.from(document.querySelectorAll<HTMLElement>("[data-i18n-key]")))
        {
            const key = element.dataset["i18nKey"];
            if (key != null)
                setLocalizedContent(element, this.chargy.GetLocalizedMessage(key));
        }

        for (const element of Array.from(document.querySelectorAll<HTMLElement>("[data-i18n-title-key]")))
        {
            const key = element.dataset["i18nTitleKey"];
            if (key != null)
                element.title = this.chargy.GetLocalizedMessage(key);
        }

        for (const element of Array.from(document.querySelectorAll<HTMLElement>("[data-i18n-aria-label-key]")))
        {
            const key = element.dataset["i18nAriaLabelKey"];
            if (key != null)
                element.setAttribute("aria-label", this.chargy.GetLocalizedMessage(key));
        }

        for (const element of Array.from(document.querySelectorAll<HTMLInputElement>("[data-i18n-placeholder-key]")))
        {
            const key = element.dataset["i18nPlaceholderKey"];
            if (key != null)
                element.placeholder = this.chargy.GetLocalizedMessage(key);
        }

        this.updateFullScreenButtonAccessibility(document.fullscreenElement !== null);
        this.languageButton.title = this.chargy.GetLocalizedMessage("languageButtonTitle");
        this.languageButton.setAttribute("aria-label", this.languageButton.title);
        this.languageMenuDiv.classList.remove("open");
        this.languageButton.setAttribute("aria-expanded", "false");

        this.languageFlagImage.src = "images/flags/" + this.UILanguage + ".svg";

        for (const languageMenuButton of Array.from(this.languageMenuDiv.querySelectorAll<HTMLButtonElement>("button[data-language]")))
        {
            const isActive = languageMenuButton.dataset["language"] === this.UILanguage;
            languageMenuButton.classList.toggle("active", isActive);
            languageMenuButton.setAttribute("aria-pressed", isActive ? "true" : "false");
        }

    }

    private rerenderCurrentView(): void {

        if (this.qrCodeScannerTrustAnchor != null) {
            if (this.qrCodeScannerTrustAnchorData !== null)
                void this.refreshQRCodeScannerTrustAnchorData().catch(() => {
                    this.qrCodeScannerErrorDiv.textContent = this.chargy.GetLocalizedMessage("trustStorageError");
                });
            else
                this.showQRCodeScannerTrustAnchor(this.qrCodeScannerTrustAnchor);
        }

        this.trustManagement.refresh();

        if (this.currentVerificationReport !== null)
        {
            this.renderCurrentVerificationReport();
            return;
        }

        if (this.currentChargeTransparencyRecord != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showChargeTransparencyRecord(this.currentChargeTransparencyRecord);
            return;
        }

        if (this.currentChargeTransparencyLiveLink != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showChargeTransparencyLiveLink(
                this.currentChargeTransparencyLiveLink,
                this.currentLiveLinkMeterValues
            );
            return;
        }

        if (this.currentPublicKeyLookup != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showPublicKeyInfo(this.currentPublicKeyLookup);
            return;
        }

        if (this.currentSimpleURL != null &&
            this.chargingSessionScreenDiv.style.display !== "none")
        {
            this.showSimpleURL(this.currentSimpleURL);
            return;
        }

        if (this.currentGlobalError != null &&
            this.errorTextDiv.style.display !== "none")
        {
            this.doGlobalError(this.currentGlobalError);
        }

    }

    //#endregion    

    private resetMapBounds(): void {

        this.minlat =  1000;
        this.maxlat = -1000;
        this.minlng =  1000;
        this.maxlng = -1000;

    }

    private clearMapMarkers(): void {

        while (this.markers.length > 0)
        {
            const marker = this.markers.pop();

            if (marker != null)
                this.map.removeLayer(marker);
        }

        this.resetMapBounds();

    }

    private resetMapView(): void {

        this.map.setView(
            this.appContext.mapbox.startGeoCoordinates,
            this.appContext.mapbox.startMapZoom
        );

    }

    private clearRenderedChargeData(resetMapView: boolean = false): void
    {

        this.stopLiveLinkRefresh();
        this.closeLiveLinkTrustDialog();
        this.liveLinkTrustRowDiv     = null;
        this.liveLinkTrustContentDiv = null;
        this.liveLinkPollContentDiv  = null;

        this.clearChargingSessionCharts();
        clearElement(this.detailedInfosDiv);
        this.clearMapMarkers();

        if (resetMapView)
            this.map.setView([50.9279287, 11.5731785], 12);

    }

    private clearChargingSessionOutput(resetMapView: boolean = false): void {

        this.clearChargingSessionCharts();
        this.clearMapMarkers();

        this.chargingSessionScreenDiv.style.display = "none";
        clearElement(this.chargingSessionScreenDiv);
        clearElement(this.detailedInfosDiv);

        if (resetMapView)
            this.resetMapView();

    }

    //#region UpdateFeedbackSection()

    public UpdateFeedbackSection(FeedbackEMail?:   string[],
                                 FeedbackHotline?: string[]): void {

        if (!this.showFeedbackSection)
        {
          //  this.feedbackDiv.style.display = "none";
            return;
        }

        this.feedbackDiv.style.display = "block";

        //#region Issue Tracker

        if (this.defaultIssueURL !== "")
        {

            this.showIssueTrackerButton.style.display = "block";

            this.showIssueTrackerButton.onclick = (): void => {
                this.issueTrackerDiv.style.display    = 'block';
                this.privacyStatement.style.display   = "none";
                this.issueTrackerText.scrollTop       = 0;
            }
        }
        else
            this.showIssueTrackerButton.style.display = "none";

        //#endregion

        //#region Feedback E-Mail

        const feedbackEMail   = FeedbackEMail   ?? this.defaultFeedbackEMail;

        if (feedbackEMail.length == 2)
        {
            this.feedbackEMailAnchor.style.display = "block";
            this.feedbackEMailAnchor.href          = "mailto:" + (feedbackEMail[0] ?? "") + (feedbackEMail[1] ?? "");
            this.feedbackEMailAnchor.textContent  += feedbackEMail[0] ?? "";
        }
        else
            this.feedbackEMailAnchor.style.display = "none";

        //#endregion

        //#region Feedback Hotline

        const feedbackHotline = FeedbackHotline ?? this.defaultFeedbackHotline;

        if (feedbackHotline.length == 2)
        {
            this.feedbackHotlineAnchor.style.display = "block";
            this.feedbackHotlineAnchor.href          = "tel:" + (feedbackHotline[0] ?? "");
            this.feedbackHotlineAnchor.textContent  += feedbackHotline[1] ?? "";
        }
        else
            this.feedbackHotlineAnchor.style.display = "none";

        //#endregion

    }

    //#endregion

    private getSessionCryptoResultText(result?: chargyInterfaces.ISessionCryptoResult|null): string
    {

        let text = this.chargy.GetLocalizedMessage("UnknownOrInvalidChargeTransparencyRecord");

        if (result?.message !== undefined)
            text = getTextFromMultilanguageText(result.message, this.UILanguage, text).trim();

        if (result?.errors            &&
            result.errors.length > 0 &&
            result.errors[0] !== undefined)
        {
            text = getTextFromMultilanguageText(result.errors[0].message, this.UILanguage, text).trim();
        }

        return text;

    }

    //#region doGlobalError(...)

    private doGlobalError(result:    chargyInterfaces.ISessionCryptoResult,
                          context?:  unknown) : void
    {

        this.currentGlobalError                      = result;
        this.currentChargeTransparencyRecord         = null;
        this.currentChargeTransparencyLiveLink       = null;
        this.currentLiveLinkMeterValues              = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;
        this.clearChargingSessionOutput(true);

        let text = this.chargy.GetLocalizedMessage("UnknownOrInvalidChargeTransparencyRecord");

        if (result.message !== undefined)
            text = getTextFromMultilanguageText(result.message, this.UILanguage, text).trim();

        if (result.errors        !== undefined &&
            result.errors.length   > 0         &&
            result.errors[0]     !== undefined)
        {
            text = getTextFromMultilanguageText(result.errors[0].message, this.UILanguage, text).trim();
        }

        this.inputDiv.style.flexDirection            = "";
        this.inputInfosDiv.style.display             = 'flex';
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display           = "none";
        this.exportButtonDiv.style.display           = "none";
        this.fileInput.value                         = "";
        this.errorTextDiv.style.display              = 'inline-block';
        setIconAndText(this.errorTextDiv, "fas fa-times-circle", text);

        console.log(text);
        console.log(context);

        this.electron.setVerificationResult(result);

    }

    //#endregion

    //#region readClipboard()

    private async readClipboard(): Promise<void>
    {
        try
        {

            const imageData = await this.electron.readClipboardImage();
            const text      = await this.electron.readClipboardText();

            if (imageData != null && imageData.byteLength > 0 && text.trim() === "")
            {
                await this.detectAndConvertContentFormat({
                    name: "clipboard.png",
                    type: "image/png",
                    data: imageData
                });
            }
            else
                await this.detectAndConvertContentFormat(this.getClipboardFileInfo(text));
        }
        catch (exception)
        {
            if (exception instanceof DOMException &&
                exception.message === "Document is not focused.")
            {
                // ignore!
            }
            else
            {
                this.doGlobalError({
                    status:    chargyInterfaces.SessionVerificationResult.UnknownSessionFormat,
                    message:   this.chargy.GetMultilanguageText("UnknownOrInvalidChargeTransparencyRecord"),
                    certainty: 0
                });
            }
        }
    }

    //#endregion

    //#region getClipboardFileInfo(...)

    private getClipboardFileInfo(text: string): chargyInterfaces.IFileInfo
    {

        const trimmedText = text.trimStart();
        let name          = "clipboard.txt";
        let type          = "text/plain";

        if (trimmedText.startsWith("<?xml"))
        {
            name = "clipboard.xml";
            type = "application/xml";
        }

        else if (trimmedText.startsWith("{") || trimmedText.startsWith("["))
        {
            name = "clipboard.json";
            type = "application/json";
        }

        return {
            name,
            type,
            data: new TextEncoder().encode(text)
        };

    }

    //#endregion

    //#region QR code scanner

    private async updateQRCodeScannerAvailability(): Promise<void> {

        const mediaDevices = navigator.mediaDevices as Partial<MediaDevices> | undefined;

        if (mediaDevices?.getUserMedia == null)
        {
            this.setQRCodeScannerButtonAvailability(false, this.chargy.GetLocalizedMessage("cameraAccessUnsupported"));
            return;
        }

        if (mediaDevices.enumerateDevices == null)
        {
            this.setQRCodeScannerButtonAvailability(true, this.chargy.GetLocalizedMessage("scanQRCodeWithCamera"));
            return;
        }

        try
        {
            const devices   = await mediaDevices.enumerateDevices();
            const hasCamera = devices.some(device => device.kind === "videoinput");

            this.setQRCodeScannerButtonAvailability(
                hasCamera,
                hasCamera
                    ? this.chargy.GetLocalizedMessage("scanQRCodeWithCamera")
                    : this.chargy.GetLocalizedMessage("noCameraAvailable")
            );
        }
        catch
        {
            this.setQRCodeScannerButtonAvailability(true, this.chargy.GetLocalizedMessage("scanQRCodeWithCamera"));
        }

    }

    private setQRCodeScannerButtonAvailability(isAvailable: boolean,
                                               title:       string): void {

        this.qrScanButton.disabled = !isAvailable;
        this.qrScanButton.title    = title;

    }

    private async openQRCodeScanner(): Promise<void> {

        if (this.qrScanButton.disabled)
            return;

        this.resetQRCodeScannerDialog(this.chargy.GetLocalizedMessage("cameraStarting"));

        try
        {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: {
                    facingMode: { ideal: "environment" }
                }
            });

            this.qrCodeScannerStream             = stream;
            this.qrCodeScannerVideo.srcObject    = stream;
            this.qrCodeScannerDiv.style.display  = "block";

            await this.qrCodeScannerVideo.play();

            this.resumeQRCodeScanner();
        }
        catch (exception)
        {
            this.closeQRCodeScanner();
            this.doGlobalError({
                status:     chargyInterfaces.SessionVerificationResult.UnknownSessionFormat,
                message:    this.chargy.GetMultilanguageText("cameraCouldNotStart"),
                exception:  exception,
                certainty:  0
            });
        }

    }

    private closeQRCodeScanner(): void
    {
        this.stopQRCodeScannerCamera();
        this.qrCodeScannerDiv.style.display = "none";
        this.qrCodeScannerIsProcessing      = false;
        this.qrCodeScannerLastText          = null;
        this.qrCodeScannerLastURL           = null;
        this.resetQRCodeScannerDialog("");
    }

    private stopQRCodeScannerCamera(): void
    {

        if (this.qrCodeScannerAnimationFrame != null)
        {
            cancelAnimationFrame(this.qrCodeScannerAnimationFrame);
            this.qrCodeScannerAnimationFrame = null;
        }

        this.qrCodeScannerVideo.pause();
        this.qrCodeScannerVideo.srcObject = null;

        if (this.qrCodeScannerStream != null)
        {
            for (const track of this.qrCodeScannerStream.getTracks())
                track.stop();

            this.qrCodeScannerStream = null;
        }

    }

    private resumeQRCodeScanner(): void {

        this.qrCodeScannerIsProcessing = false;
        this.qrCodeScannerLastText     = null;
        this.qrCodeScannerLastURL      = null;
        this.resetQRCodeScannerDialog(this.chargy.GetLocalizedMessage("cameraReady"));

        if (this.qrCodeScannerAnimationFrame == null)
            this.scanQRCodeFrame();

    }

    private resetQRCodeScannerDialog(statusText: string): void {

        this.qrCodeScannerErrorDiv.textContent             = "";
        this.qrCodeScannerStatusDiv.textContent            = statusText;
        this.qrCodeScannerResultDiv.style.display          = "none";
        this.qrCodeScannerURLActionsDiv.style.display      = "none";
        this.qrCodeScannerResultText.textContent           = "";
        this.qrCodeScannerTrustAnchor                      = null;
        this.qrCodeScannerPreviewGeneration++;
        this.qrCodeScannerTrustAnchorDiv.replaceChildren();
        this.qrCodeScannerTrustAnchorActionsDiv.replaceChildren();
        this.qrCodeScannerTrustAnchorActionsDiv.hidden = true;
        this.qrCodeScannerTrustAnchorDiv.hidden            = true;
        this.qrCodeScannerRawContentDiv.hidden             = false;
        this.qrCodeScannerDiv.classList.remove("showingTrustAnchor");

    }

    private setQRCodeScannerStatus(statusText: string): void {
        this.qrCodeScannerStatusDiv.textContent = statusText;
    }

    private scanQRCodeFrame(): void {

        if (this.qrCodeScannerDiv.style.display !== "block")
        {
            this.qrCodeScannerAnimationFrame = null;
            return;
        }

        if (!this.qrCodeScannerIsProcessing &&
            this.qrCodeScannerVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
            this.qrCodeScannerVideo.videoWidth  > 0 &&
            this.qrCodeScannerVideo.videoHeight > 0)
        {
            const canvas  = this.qrCodeScannerCanvas;
            const context = canvas.getContext("2d", { willReadFrequently: true });

            if (context != null)
            {
                canvas.width  = this.qrCodeScannerVideo.videoWidth;
                canvas.height = this.qrCodeScannerVideo.videoHeight;

                context.drawImage(this.qrCodeScannerVideo, 0, 0, canvas.width, canvas.height);

                const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
                const qrText    = readQRCodeTextFromImageData({
                                      data:   imageData.data,
                                      width:  imageData.width,
                                      height: imageData.height
                                  });

                if (qrText != null &&
                    qrText !== this.qrCodeScannerLastText)
                {
                    this.qrCodeScannerLastText = qrText;
                    void this.handleScannedQRCodeText(qrText);
                }
            }
        }

        if (this.qrCodeScannerStream != null)
            this.qrCodeScannerAnimationFrame = requestAnimationFrame(() => { this.scanQRCodeFrame(); });
        else
            this.qrCodeScannerAnimationFrame = null;

    }

    private async handleScannedQRCodeText(qrText: string): Promise<void> {

        this.qrCodeScannerIsProcessing = true;
        this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("qrCodeDetected"));

        const trustAnchor = parseScannedTrustAnchor(qrText);
        if (trustAnchor.kind === "anchor")
        {
            this.showQRCodeScannerTrustAnchor(trustAnchor.preview);
            return;
        }
        if (trustAnchor.kind === "invalid")
        {
            this.showQRCodeScannerRejectedText(qrText, {
                status: chargyInterfaces.SessionVerificationResult.UnknownSessionFormat,
                certainty: 0
            });
            this.qrCodeScannerErrorDiv.textContent = this.chargy.GetLocalizedMessage("trustAnchorInvalid") + " " + trustAnchor.message;
            this.qrCodeScannerURLActionsDiv.style.display = "none";
            this.qrCodeScannerLastURL = null;
            this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("trustAnchorInvalid"));
            return;
        }

        const detected = await this.detectAndConvertContentFormat(
            {
                name: "qr-code.txt",
                type: "text/plain",
                data: new TextEncoder().encode(qrText)
            },
            {
                prepareUI: false,
                onError:   result => { this.showQRCodeScannerRejectedText(qrText, result); }
            }
        );

        if (detected)
            this.closeQRCodeScanner();

    }

    private showQRCodeScannerTrustAnchor(preview: TrustAnchorPreview, supplied?: StoredTrustAnchorData, historicalReference: boolean = false): void
    {
        this.qrCodeScannerEmbeddedStatement = supplied ?? null;
        this.qrCodeScannerHistoricalReference = historicalReference;
        this.qrCodeScannerTrustAnchorAbort?.abort();
        this.qrCodeScannerTrustAnchorAbort = null;
        this.qrCodeScannerTrustAnchorData = null;
        const generation = ++this.qrCodeScannerPreviewGeneration;
        this.qrCodeScannerTrustAnchor = preview;
        this.stopQRCodeScannerCamera();
        this.qrCodeScannerDiv.style.display = "block";
        this.qrCodeScannerDiv.classList.add("showingTrustAnchor");
        const intro = this.qrCodeScannerDiv.querySelector<HTMLElement>(".headline .intro");
        if (intro !== null) {
            intro.dataset["i18nKey"] = "trustAnchorPreviewTitle";
            intro.textContent = this.chargy.GetLocalizedMessage("trustAnchorPreviewTitle");
        }
        this.qrCodeScannerRescanButton.style.display = "none";
        this.qrCodeScannerErrorDiv.textContent = "";
        this.qrCodeScannerResultDiv.style.display = "flex";
        this.qrCodeScannerRawContentDiv.hidden = true;
        this.qrCodeScannerURLActionsDiv.style.display = "none";
        this.qrCodeScannerLastURL = null;
        this.qrCodeScannerTrustAnchorDiv.hidden = false;
        this.qrCodeScannerTrustAnchorDiv.dataset["stage"] = "preview";
        this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "false");
        this.mountQRCodeScannerTrustAnchorContent(renderTrustAnchorPreview(
            preview, this.UILanguage, key => this.chargy.GetLocalizedMessage(key), {
                onImport: () => { void this.importQRCodeScannerTrustAnchor(preview, generation); },
                onDiscard: () => { this.closeQRCodeScanner(); }
            }
        ));
        if (supplied !== undefined)
            this.qrCodeScannerTrustAnchorDiv.appendChild(document.createElement('p')).textContent = this.chargy.GetLocalizedMessage('poiEmbeddedImportNotice');
        this.setQRCodeScannerStatus("");
    }

    private async importQRCodeScannerTrustAnchor(preview: TrustAnchorPreview, generation: number): Promise<void>
    {
        if (generation !== this.qrCodeScannerPreviewGeneration)
            return;
        const controls = [...this.qrCodeScannerDiv.querySelectorAll<HTMLButtonElement>("button")]
            .map(button => ({ button, disabled: button.disabled }));
        for (const { button } of controls)
            if (button.dataset["action"] !== "discard")
                button.disabled = true;
        const controller = new AbortController();
        this.qrCodeScannerTrustAnchorAbort?.abort();
        this.qrCodeScannerTrustAnchorAbort = controller;
        this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "true");
        this.qrCodeScannerErrorDiv.textContent = "";
        this.setQRCodeScannerStatus(this.chargy.GetLocalizedMessage("trustDataLoading"));
        let phase: "download" | "storage" = "download";
        try {
            const data = this.qrCodeScannerEmbeddedStatement !== null
                ? parseTrustAnchorData(preview.anchor, this.qrCodeScannerEmbeddedStatement, bundledTrustedPublicKeys)
                : await downloadTrustAnchorData(preview.anchor, {
                signal: controller.signal, allowances: this.transportAllowances, additionalKeys: bundledTrustedPublicKeys
            });
            if (generation !== this.qrCodeScannerPreviewGeneration)
                return;
            this.qrCodeScannerTrustAnchorData = data;
            phase = "storage";
            let { record, deleted } = await this.trustStore.trustSnapshot(trustAnchorStorageId(preview.anchor));
            controller.signal.throwIfAborted();
            if (generation !== this.qrCodeScannerPreviewGeneration)
                return;
            const validation = validateTrustAnchorData(preview.anchor, data, record, bundledTrustedPublicKeys, deleted);
            let preserveCurrentReference = false;
            if (this.qrCodeScannerHistoricalReference && !data.statement.isValidAt(Date.now()) && record?.downloadedData !== undefined) {
                try {
                    preserveCurrentReference = validateTrustAnchorData(preview.anchor,
                        parseTrustAnchorData(preview.anchor,record.downloadedData,bundledTrustedPublicKeys),record,bundledTrustedPublicKeys,deleted).canTrustKeys;
                }
                catch { /* A malformed stored reference may be replaced by a genuinely verified one. */ }
            }
            if (validation.canTrustKeys || this.qrCodeScannerHistoricalReference &&
                validateHistoricalReferenceData(preview.anchor,data,record,bundledTrustedPublicKeys,deleted).canTrustKeys) {
                if (!preserveCurrentReference)
                    await this.trustStore.importAnchor(preview.anchor, preview.text, data.document, controller.signal);
                ({ record, deleted } = await this.trustStore.trustSnapshot(trustAnchorStorageId(preview.anchor)));
            }
            if (generation === this.qrCodeScannerPreviewGeneration) {
                this.renderQRCodeScannerTrustAnchorData(preview, data, record, deleted);
                this.trustManagement.refresh();
            }
        }
        catch {
            if (generation === this.qrCodeScannerPreviewGeneration && !controller.signal.aborted) {
                if (phase === "storage" && this.qrCodeScannerTrustAnchorData !== null)
                    this.renderQRCodeScannerTrustAnchorData(preview, this.qrCodeScannerTrustAnchorData, undefined,
                        new Set(bundledTrustedPublicKeys.map(key => key.id)));
                this.qrCodeScannerErrorDiv.textContent = this.chargy.GetLocalizedMessage(phase === "download" ? "trustDataDownloadFailed" : "trustStorageError");
                this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "false");
                this.setQRCodeScannerStatus("");
                for (const { button, disabled } of controls)
                    button.disabled = disabled;
            }
        }
        finally {
            if (this.qrCodeScannerTrustAnchorAbort === controller)
                this.qrCodeScannerTrustAnchorAbort = null;
        }
    }

    private renderQRCodeScannerTrustAnchorData(preview: TrustAnchorPreview, data: LoadedTrustAnchorData,
                                               record: StoredTrustAnchor | undefined, deleted: ReadonlySet<string>): void {
        const generation = ++this.qrCodeScannerPreviewGeneration;
        this.qrCodeScannerTrustAnchorDiv.dataset["stage"] = "downloaded";
        this.qrCodeScannerTrustAnchorDiv.setAttribute("aria-busy", "false");
        this.setQRCodeScannerStatus("");
        const content = renderTrustAnchorData(preview.anchor, data, {
            record, deleted, bundled: bundledTrustedPublicKeys, localize: key => this.chargy.GetLocalizedMessage(key),
            historicalReference:this.qrCodeScannerHistoricalReference,
            onChange: async (keyId, trusted) => {
                if (generation !== this.qrCodeScannerPreviewGeneration || record === undefined)
                    return;
                await this.trustStore.setKeyTrust(record.id, keyId, trusted);
                if (generation === this.qrCodeScannerPreviewGeneration)
                    await this.refreshQRCodeScannerTrustAnchorData();
                this.trustManagement.refresh();
            }
        });
        const actions = content.appendChild(document.createElement("div"));
        actions.className = "trustAnchorPreviewActions";
        const reload = actions.appendChild(document.createElement("button"));
        reload.type = "button";
        reload.textContent = this.chargy.GetLocalizedMessage("trustDataReload");
        reload.dataset["action"] = "reload";
        reload.onclick = (): void => { void this.importQRCodeScannerTrustAnchor(preview, generation); };
        const close = actions.appendChild(document.createElement("button"));
        close.type = "button";
        close.textContent = this.chargy.GetLocalizedMessage("trustCloseLabel");
        close.dataset["action"] = "discard";
        close.onclick = (): void => { this.closeQRCodeScanner(); void this.sessionPOIPanel?.mount(); };
        this.mountQRCodeScannerTrustAnchorContent(content);
    }

    private mountQRCodeScannerTrustAnchorContent(content: HTMLElement): void {
        const actions = content.querySelector<HTMLElement>(".trustAnchorPreviewActions");
        this.qrCodeScannerTrustAnchorActionsDiv.replaceChildren(...(actions === null ? [] : [actions]));
        this.qrCodeScannerTrustAnchorActionsDiv.hidden = actions === null;
        this.qrCodeScannerTrustAnchorDiv.replaceChildren(content);
    }

    private async refreshQRCodeScannerTrustAnchorData(): Promise<void> {
        const preview = this.qrCodeScannerTrustAnchor;
        const data = this.qrCodeScannerTrustAnchorData;
        const generation = this.qrCodeScannerPreviewGeneration;
        if (preview === null || data === null)
            return;
        const { record, deleted } = await this.trustStore.trustSnapshot(trustAnchorStorageId(preview.anchor));
        if (generation === this.qrCodeScannerPreviewGeneration)
            this.renderQRCodeScannerTrustAnchorData(preview, data, record, deleted);
    }

    private showQRCodeScannerRejectedText(qrText: string,
                                          result: chargyInterfaces.ISessionCryptoResult): void {

        const url = this.tryParseQRCodeURL(qrText);

        this.qrCodeScannerErrorDiv.textContent        = this.getSessionCryptoResultText(result);
        this.qrCodeScannerResultDiv.style.display     = "flex";
        this.qrCodeScannerResultText.textContent      = qrText;
        this.qrCodeScannerURLActionsDiv.style.display = url != null
                                                            ? "block"
                                                            : "none";
        this.qrCodeScannerLastURL                     = url;

        this.setQRCodeScannerStatus(
            url != null
                ? this.chargy.GetLocalizedMessage("qrCodeContainsURL")
                : this.chargy.GetLocalizedMessage("qrCodeContainsNoRecord")
        );

    }

    private tryParseQRCodeURL(qrText: string): URL|null {

        try
        {
            const url = new URL(qrText.trim());

            return url.protocol === "https:" || url.protocol === "http:"
                       ? url
                       : null;
        }
        catch
        {
            return null;
        }

    }

    private isSVGFileInfo(fileInfo: chargyInterfaces.IFileInfo): boolean {

        return fileInfo.type?.toLowerCase() === "image/svg+xml" ||
               getMimeTypeFromFileName(fileInfo.path ?? fileInfo.name) === "image/svg+xml";

    }

    private textFileNameForQRCodeContent(fileName: string,
                                         qrText:   string): string {

        const baseFileName = fileName.replace(/\.[^/.\\]+$/, "");
        const trimmedText  = qrText.trimStart();

        if (trimmedText.startsWith("<?xml") ||
            trimmedText.startsWith("<"))
        {
            return baseFileName + ".xml";
        }

        if (trimmedText.startsWith("{") ||
            trimmedText.startsWith("["))
        {
            return baseFileName + ".json";
        }

        return baseFileName + ".txt";

    }

    private svgImageSize(svgText: string): { width: number; height: number }|null {

        const svgDocument = new DOMParser().parseFromString(svgText, "image/svg+xml");
        const svgElement  = svgDocument.documentElement;

        if (svgElement.nodeName.toLowerCase() !== "svg")
            return null;

        const widthAttribute  = Number.parseFloat(svgElement.getAttribute("width")  ?? "");
        const heightAttribute = Number.parseFloat(svgElement.getAttribute("height") ?? "");

        if (Number.isFinite(widthAttribute)  && widthAttribute  > 0 &&
            Number.isFinite(heightAttribute) && heightAttribute > 0)
        {
            return {
                width:   widthAttribute,
                height:  heightAttribute
            };
        }

        const viewBoxValues = svgElement.getAttribute("viewBox")?.
                                         trim().
                                         split(/[\s,]+/).
                                         map(value => Number.parseFloat(value));
        const viewBoxWidth  = viewBoxValues?.[2];
        const viewBoxHeight = viewBoxValues?.[3];

        if (viewBoxValues != null         &&
            viewBoxValues.length >= 4     &&
            viewBoxWidth        != null   &&
            viewBoxHeight       != null   &&
            Number.isFinite(viewBoxWidth) &&
            Number.isFinite(viewBoxHeight) &&
            viewBoxWidth  > 0             &&
            viewBoxHeight > 0)
        {
            return {
                width:   viewBoxWidth,
                height:  viewBoxHeight
            };
        }

        return null;

    }

    private svgTextWithExplicitSize(svgText: string,
                                    width:   number,
                                    height:  number): string {

        const svgDocument = new DOMParser().parseFromString(svgText, "image/svg+xml");
        const svgElement  = svgDocument.documentElement;

        if (svgElement.nodeName.toLowerCase() !== "svg")
            return svgText;

        svgElement.setAttribute("width",  width. toString());
        svgElement.setAttribute("height", height.toString());

        return new XMLSerializer().serializeToString(svgDocument);

    }

    private async readQRCodeTextFromSVG(svgText: string): Promise<string|undefined> {

        if (typeof Blob === "undefined" ||
            typeof URL  === "undefined" ||
            typeof Image === "undefined" ||
            typeof document === "undefined")
        {
            return undefined;
        }

        const imageSize = this.svgImageSize(svgText);

        if (imageSize == null)
            return undefined;

        const scale        = Math.max(1, Math.ceil(512 / Math.max(imageSize.width, imageSize.height)));
        const canvasWidth  = Math.ceil(imageSize.width  * scale);
        const canvasHeight = Math.ceil(imageSize.height * scale);
        const imageBlob    = new Blob(
            [ this.svgTextWithExplicitSize(svgText, imageSize.width, imageSize.height) ],
            { type: "image/svg+xml" }
        );
        const imageURL     = URL.createObjectURL(imageBlob);

        try
        {

            const image = new Image();

            await new Promise<void>((resolve, reject) => {
                image.onload  = (): void => { resolve(); };
                image.onerror = (): void => { reject(new Error("Could not decode SVG image.")); };
                image.src     = imageURL;
            });

            const canvas  = document.createElement("canvas");
            canvas.width  = canvasWidth;
            canvas.height = canvasHeight;

            const context = canvas.getContext("2d", { willReadFrequently: true });

            if (context == null)
                return undefined;

            context.fillStyle = "#ffffff";
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);

            const imageData = context.getImageData(0, 0, canvas.width, canvas.height);

            return readQRCodeTextFromImageData({
                data:    imageData.data,
                width:   imageData.width,
                height:  imageData.height
            });

        }
        catch
        {
            return undefined;
        }
        finally
        {
            URL.revokeObjectURL(imageURL);
        }

    }

    private async expandSVGQRCodeFiles(fileInfos: chargyInterfaces.IFileInfo[]): Promise<chargyInterfaces.IFileInfo[]> {

        const expandedFiles = new Array<chargyInterfaces.IFileInfo>();

        for (const fileInfo of fileInfos)
        {

            if (fileInfo.data != null &&
                this.isSVGFileInfo(fileInfo))
            {

                const svgText = new TextDecoder("utf-8").decode(fileInfo.data);
                const qrText  = await this.readQRCodeTextFromSVG(svgText);

                if (qrText != null &&
                    qrText.length > 0)
                {
                    expandedFiles.push({
                        name:  this.textFileNameForQRCodeContent(fileInfo.name, qrText),
                        path:  fileInfo.path,
                        type:  "text/plain",
                        data:  new TextEncoder().encode(qrText),
                        info:  "Text extracted from SVG QR code image"
                    });
                    continue;
                }

            }

            expandedFiles.push(fileInfo);

        }

        return expandedFiles;

    }

    //#endregion

    //#region readFile(s)FromDisk()

    private async readFileFromDisk(file: string|File): Promise<void> {

        if (typeof file == 'string')
            await this.readFilesFromDisk([ file ]);
        else
            await this.readFilesFromDisk([ file ]);

    }

    private async readFilesFromDisk(files: string[]|FileList|File[]): Promise<void> {
        if (files.length > 0)
        {

            //#region Map file names

            const filesToLoad = new Array<chargyInterfaces.IFileInfo>();

            for (const file of files)
            {
                if (typeof file === 'string')
                    filesToLoad.push({ name: file });
                else
                    filesToLoad.push(file);
            }

            //#endregion

            const loadedFiles = new Array<chargyInterfaces.IFileInfo>();

            for (const filename of filesToLoad)
            {
                if (filename.name.trim() != "" && filename.name != "." && !filename.name.startsWith('-'))
                {
                    try
                    {

                        const fileData = filename instanceof File
                                             ? await filename.arrayBuffer()
                                             : await this.electron.readFile((filename.path ?? filename.name).replace("file://", ""));
                        const suppliedFileType = filename.type?.trim();
                        const fileType = suppliedFileType != null && suppliedFileType !== "" ? suppliedFileType :
                                         getMimeTypeFromFileName(filename.path ?? filename.name);

                        loadedFiles.push({
                                       "name":  filename.name,
                                       "path":  filename.path,
                                       "type":  fileType,
                                       "data":  fileData
                                    });

                    }
                    catch (exception) {
                        loadedFiles.push({
                            "name":       filename.name,
                            "path":       filename.path,
                            "error":      this.chargy.GetLocalizedMessage("invalidChargeTransparencyRecord"),
                            "exception":  exception
                         });
                    }
                }
            }


            // The command line has no screen to show a report on; there such a file
            // stays what it is without this view, an archive like any other.
            const report = this.appContext.noGUI
                               ? { outcome: 'none' as const }
                               : selectVerificationReport(loadedFiles);

            if (report.outcome === 'ambiguous')
                this.doGlobalError({
                    status:     chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                    message:    this.chargy.GetMultilanguageText("verificationReportAlone"),
                    certainty:  0
                });

            else if (report.outcome === 'report')
                this.openAndShowVerificationReport(report.file);

            else if (loadedFiles.length > 0)
                await this.detectAndConvertContentFormat(await this.expandSVGQRCodeFiles(loadedFiles));

        }
    }

    //#endregion

    //#region Verification reports

    private openAndShowVerificationReport(file: chargyInterfaces.IFileInfo): void {

        // A detection still running must not replace the report later.
        ++this.inputDetectionGeneration;

        try
        {

            if (file.data === undefined)
                throw new Error("The file could not be read");

            this.showVerificationReport(openVerificationReport(file.data), 'opened', null);

        }
        catch (exception)
        {

            // A damaged file is lost, one from a newer version only needs a newer application.
            // Only Core's own message tells the two apart, so it is shown as well, as its words.
            const message = this.chargy.GetMultilanguageText("verificationReportUnreadable");
            const label   = this.chargy.GetMultilanguageText("verificationReportLibraryMessage");
            const reason  = exception instanceof Error ? exception.message : String(exception);

            this.doGlobalError({
                status:     chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message:    Object.fromEntries(Object.entries(message).map(([ language, text ]) =>
                                [ language, [ text, label[language], reason ].join(" ") ])),
                exception:  exception,
                certainty:  0
            });

        }

    }

    private async createAndShowVerificationReport(): Promise<void> {

        const inputs     = this.capturedReportInputs;
        const generation = this.inputDetectionGeneration;

        if (inputs === null || this.verificationReportButton.disabled)
            return;

        this.verificationReportButton.disabled = true;

        try
        {

            const review = await createVerificationReport(
                inputs,
                applicationIdentityInput({
                    version:     this.packageJson.version,
                    commit:      buildCommit,
                    guiVersion:  guiPackageJson.version,
                    versions:    this.appContext.versions,
                    platform:    this.appContext.platform,
                    artifacts:   await this.electron.getApplicationArtifacts()
                }),
                this.chargy.validationRules
            );

            // Other files were loaded, or the session was left, while this was calculated.
            if (generation === this.inputDetectionGeneration && inputs === this.capturedReportInputs)
            {
                const record = this.currentChargeTransparencyRecord;
                this.showVerificationReport(review, 'created', record === null ? null : {
                    record,
                    inputs,
                    selectedSession: record.chargingSessions?.find(session =>
                        this.sessionElements.get(session)?.classList.contains("activated") === true)
                });
            }

        }
        catch (exception)
        {
            alert(this.chargy.GetLocalizedMessage("createVerificationReportFailed") +
                  (exception instanceof Error ? exception.message : String(exception)));
        }
        finally
        {
            this.verificationReportButton.disabled = false;
        }

    }

    /** A report is a statement about files as a whole, so it replaces the entire screen. */
    private showVerificationReport(review: chargyLib.VerificationReview,
                                   origin: VerificationReportOrigin,
                                   source: VerificationReportSource | null): void
    {

        this.clearRenderedChargeData(true);

        this.currentGlobalError                      = null;
        this.currentChargeTransparencyRecord         = null;
        this.currentChargeTransparencyLiveLink       = null;
        this.currentLiveLinkMeterValues              = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;
        this.capturedReportInputs                    = null;

        this.updateAvailableScreen.style.display     = "none";
        this.inputDiv.style.flexDirection            = "";
        this.inputInfosDiv.style.display             = "none";
        this.aboutScreenDiv.style.display            = "none";
        this.settingsScreenDiv.style.display         = "none";
        this.chargingSessionScreenDiv.style.display  = "none";
        this.chargingSessionScreenDiv.innerText      = "";
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.errorTextDiv.style.display              = "none";
        this.inputButtonsDiv.style.display           = "block";
        this.exportButtonDiv.style.display           = "none";

        this.currentVerificationReport               = { review, origin, source };
        this.renderCurrentVerificationReport();
        this.verificationReportScreenDiv.scrollTop   = 0;

    }

    /** Shows the record again as it was left, so that another report can be created, too. */
    private returnToReportedRecord(source: VerificationReportSource): void {

        this.capturedReportInputs = source.inputs;
        this.showChargeTransparencyRecord(source.record);

        // The first charging session is already selected.
        if (source.selectedSession !== undefined && source.selectedSession !== source.record.chargingSessions?.[0])
            this.sessionElements.get(source.selectedSession)?.click();

    }

    private renderCurrentVerificationReport(): void {

        const current = this.currentVerificationReport;

        if (current === null)
            return;

        this.verificationReportScreenDiv.replaceChildren(
            renderVerificationReport(current.review, document, {
                language:         this.UILanguage,
                localize:         key => this.chargy.GetLocalizedMessage(key),
                origin:           current.origin,
                validationRules:  () => this.chargy.validationRules,
                onExport:         async file => {
                    // The report shows the name of what was saved, or the message of an
                    // error, next to its buttons - so not saving has to be one as well.
                    let saved: boolean;
                    try
                    {
                        saved = await this.electron.saveVerificationReport(file.name, file.data);
                    }
                    catch (exception)
                    {
                        throw new Error(this.chargy.GetLocalizedMessage("verificationReportSaveFailed") +
                                        (exception instanceof Error ? exception.message : String(exception)),
                                        { cause: exception });
                    }
                    if (!saved)
                        throw new Error(this.chargy.GetLocalizedMessage("verificationReportNotSaved"));
                }
            })
        );
        this.verificationReportScreenDiv.style.display = "block";

    }

    private hideVerificationReport(): void {
        this.currentVerificationReport                 = null;
        this.verificationReportScreenDiv.style.display = "none";
        this.verificationReportScreenDiv.replaceChildren();
    }

    //#endregion



    //#region Charge Transparency Record export helpers

    private getChargeTransparencyRecordExportStatus(CTR: chargeTransparencyRecord.IChargeTransparencyRecord): chargyInterfaces.SessionVerificationResult|undefined {

        if (CTR.verificationResult?.status != null)
            return CTR.verificationResult.status;

        if (CTR.chargingSessions?.length === 1)
            return CTR.chargingSessions[0]?.verificationResult?.status;

        return CTR.status;

    }

    private getChargeTransparencyRecordExportJSON(record?:chargeTransparencyRecord.IChargeTransparencyRecord,evidenceOwner?:object): string {

        const CTR = record??this.currentChargeTransparencyRecord;

        if (CTR == null)
            return "{}";

        const runtimeKeys = new Set([
            "GUI",
            "ctr",
            "chargingSession",
            "measurement",
            "method",
            "chargingStationOperator",
            "chargingPool",
            "chargingStation",
            "EVSE",
            "meter"
        ]);

        const serializedCTR = JSON.stringify(
            CTR,
            (key: string, value: unknown) => {
                // OCMF retains the original container key in this public value/XY wrapper.
                // Preserve it for conflict diagnostics; runtime crypto key objects are not exportable.
                if (key === 'publicKey')
                    return typeof value === 'string' || publicKeyInfo.IsAPublicKeyXY(value) ? value : undefined;
                return runtimeKeys.has(key) ? undefined : value;
            }
        );

        const exportCTR = JSON.parse(serializedCTR) as chargeTransparencyRecord.IChargeTransparencyRecord;
        const poi = this.sessionPOISources.get(evidenceOwner??CTR);
        if (poi?.length === 1 && poi[0] !== undefined && poi[0].error === undefined){
            const completedSessionId=this.currentChargeTransparencyLiveLink===evidenceOwner&&CTR.chargingSessions?.length===1?CTR.chargingSessions[0]?.['@id']:undefined;
            exportCTR['poiEvidence'] = exportSessionPOIEvidence({...poi[0],...(completedSessionId===undefined?{}:{sessionId:completedSessionId})});
        }
        const status    = this.getChargeTransparencyRecordExportStatus(CTR);

        if (status != null)
            exportCTR.status = status;

        return JSON.stringify(exportCTR, null, 4);

    }

    //#endregion


    //#region checkApplicationHashSignature(...)

    private async checkApplicationHashSignature(app:        AppVersions | null | undefined,
                                                version:    AppVersion | null | undefined,
                                                _package:   AppVersionPackage | null | undefined,
                                                signature:  AppVersionSignature | null | undefined): Promise<{ valid: boolean; label: string }>
    {

        if (app == null || version == null || _package == null || signature == null)
            return { valid: false, label: this.chargy.GetLocalizedMessage("Invalid signature") };

        try {

            const toCheck = {
                "name":                 app.name,
                "description":          app.description,

                "version": {
                    "version":              this.packageJson.version,
                    "releaseDate":          version.releaseDate,
                    "description":          version.description,
                    "tags":                 version.tags,

                    "package": {
                        "name":                 _package.name,
                        "description":          _package.description,
                        "additionalInfo":       _package.additonalInfo,
                        "platform":             _package.platform,
                        "isInstaller":          _package.isInstaller, // Note: Might be null! Keep null values!
                        "cryptoHashValue":      this.applicationHash,

                        "signature": {
                            "signer":               signature.signer,
                            "timestamp":            signature.timestamp,
                            "comment":              signature.comment,
                            "algorithm":            signature.algorithm,
                            "format":               signature.format
                        }

                    }

                }

            };

            //ToDo: Checking the timestamp might be usefull!

            const Input        = JSON.stringify(toCheck);
            const sha256value  = await chargyLib.sha256(Input);
            // secp256k1 verification is provided by @noble/curves through ChargyCore.
            const result       = chargyLib.createCompatibleCurve('secp256k1').
                                        keyFromPublic(signature.publicKey, 'hex').
                                        verify       (sha256value,
                                                      signature.signature);

            if (result)
                return { valid: true, label: signature.signer };


        }
        catch (_exception)
        {
            // Signature verification failures are rendered as an invalid signature below.
        }

        return { valid: false, label: signature.signer };

    }

    //#endregion


    //#region handleHttpRequest(...)

    private async handleHttpRequest(request: ChargyHttpRequest): Promise<void>
    {

        try
        {

            const result = await this.chargy.DetectAndConvertContentFormat([{
                name:  "http request",
                type:  request.contentType,
                data:  request.data
            }]);

            // A charge transparency record carries its verdicts inside the
            // charging sessions it describes, and the HTTP layer reads them
            // from there. A live link describes a session that is still
            // running and has no such list, so its verdict is stated here -
            // the same one the window shows and the command line prints.
            const verificationResults = chargeTransparencyLiveLink.IsAChargeTransparencyLiveLink(result)
                                            ? this.liveLinkVerificationResults(
                                                  result,
                                                  await this.chargy.TryToParseLiveLinkMeterValues(result) ?? null
                                              )
                                            : null;

            this.electron.completeHttpRequest(request.id, {
                ok:      true,
                result:  toHttpResult(result),
                ...(verificationResults !== null ? { verificationResults } : {})
            });

        }
        catch (exception)
        {
            this.electron.completeHttpRequest(request.id, {
                ok:       false,
                message:  exception instanceof Error
                              ? exception.message
                              : "Invalid transparency format!"
            });
        }

    }

    //#endregion


    //#region detectAndConvertContentFormat (FileInfos)

    private parseExternalURLConfig(configText: string): ExternalURLRule[]
    {
        return parseExternalURLConfig(configText);
    }

    private async loadExternalURLConfigText(): Promise<string>
    {
        return this.electron.readExternalURLConfig();
    }

    private findExternalURLRule(verifyURL: URL,
                                rules:     ExternalURLRule[]): ExternalURLRule|null
    {
        return findExternalURLRule(verifyURL, rules);
    }

    private async detectAndConvertContentFormat(FileInfos:  Array<chargyInterfaces.IFileInfo>|chargyInterfaces.IFileInfo|string,
                                                options?:   DetectionOptions): Promise<boolean> {
        const detectionGeneration = ++this.inputDetectionGeneration;

        const trustAnchor = await findTrustAnchorImport(FileInfos);
        if (detectionGeneration !== this.inputDetectionGeneration || options?.isCurrent !== undefined && !options.isCurrent())
            return false;
        if (trustAnchor.kind !== "other") {
            if (trustAnchor.kind === "anchor" && options?.liveReload !== true) {
                this.showQRCodeScannerTrustAnchor(trustAnchor.preview);
                return true;
            }
            const error = {
                status: chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message: this.chargy.GetMultilanguageText(trustAnchor.kind === "invalid" ? trustAnchor.messageKey ?? "trustAnchorInvalid" : "trustAnchorInvalid"),
                exception: new Error(trustAnchor.kind === "invalid" ? trustAnchor.message : "A live response must contain session data, not a trust anchor"),
                certainty: 0
            };
            if (options?.onError !== undefined)
                options.onError(error);
            else
                this.doGlobalError(error);
            return false;
        }

        if (options?.prepareUI !== false)
        {
            this.inputInfosDiv.style.display = 'none';
            this.errorTextDiv.style.display  = 'none';
        }

        let result:DetectionResult;
        const poiEvidence = readSessionPOIEvidence(FileInfos);

        // The last moment these bytes are untouched. A running live link never
        // has a final set of them, so there is no report of it.
        this.capturedReportInputs = options?.liveReload === true
                                        ? null
                                        : captureReportInputs(
                                              typeof FileInfos === 'string'
                                                  ? [{ name: "clipboard.txt", data: new TextEncoder().encode(FileInfos) }]
                                                  : chargyInterfaces.isIFileInfo(FileInfos)
                                                        ? [ FileInfos ]
                                                        : FileInfos
                                          );

        try
        {

            if (typeof FileInfos === 'string')
                result = await this.chargy.DetectAndConvertContentFormat(
                                   [{
                                       name:  "clipboard",
                                       data:  new TextEncoder().encode(FileInfos)
                                   }]
                               );

            else if (chargyInterfaces.isIFileInfo(FileInfos))
                result = await this.chargy.DetectAndConvertContentFormat([ FileInfos ]);

            else
                result = await this.chargy.DetectAndConvertContentFormat(FileInfos);

        }
        catch (exception)
        {
            result = {
                status:     chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message:    this.chargy.GetMultilanguageText("UnknownOrInvalidChargeTransparencyRecord"),
                exception:  exception,
                certainty:  0
            };
        }

        if (detectionGeneration !== this.inputDetectionGeneration || options?.isCurrent !== undefined && !options.isCurrent())
            return false;

        if (chargeTransparencyRecord.IsAChargeTransparencyRecord(result))
        {
            this.sessionPOISources.set(result, poiEvidence);

            if (this.appContext.noGUI)
            {
                this.publishVerificationResult(result);
                return true;
            }

            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            this.showChargeTransparencyRecord(result);

            if (this.appContext.isDebug)
                this.publishVerificationResult(result);

            return true;

        }

        if (chargeTransparencyLiveLink.IsAChargeTransparencyLiveLink(result))
        {
            const predecessor = this.currentChargeTransparencyLiveLink;
            let liveState:LivePOIState|undefined;
            const previous=options?.liveReload===true&&predecessor!==null?this.livePOIStates.get(predecessor):undefined;
            const previousEvidence=previous?.evidence;
            const original=originalLiveInput(FileInfos);
            try{
                if(poiEvidence.length>0||previous!==undefined||options?.recoveredLive!==undefined){
                    if(original===undefined)throw new Error('Original JSON live document required');
                    liveState=options?.recoveredLive??prepareLivePOIState(original,poiEvidence,previous);
                }
            }catch(error){
                if(previous!==undefined&&original!==undefined){
                    try{await observeRejectedLiveCandidate(new POITrustService(this.trustStore,bundledTrustedPublicKeys),previous,original,options?.signal??new AbortController().signal);}
                    catch{/* A rejected update cannot grant success when its journal cannot be updated. */}
                }
                const rejected={status:chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,message:this.chargy.GetMultilanguageText('poiLiveRejected'),exception:error,certainty:0};
                if(options?.onError!==undefined)options.onError(rejected);else this.doGlobalError(rejected);return false;
            }
            if(original!==undefined)this.liveOriginalInputs.set(result,original);
            this.sessionPOISources.set(result,liveState?.evidence??poiEvidence);

            const meterValues = await this.chargy.TryToParseLiveLinkMeterValues(result) ?? null;

            if (detectionGeneration !== this.inputDetectionGeneration || options?.isCurrent !== undefined && !options.isCurrent())
                return false;

            const signedValues = chargyLib.asJSONObject(result["signedMeterValues"]);
            const values = signedValues?.["values"];
            if (options?.liveReload === true && Array.isArray(values) && values.length > 0 && meterValues === null)
            {
                let error: chargyInterfaces.ISessionCryptoResult = {
                    status: chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                    message: this.chargy.GetMultilanguageText("livePollConversionError"),
                    certainty: 0
                };
                const encodings = signedValues?.["encodings"];
                // Core's live-link adapter returns undefined for unparseable
                // readings. Ask the OCMF parser for its diagnostic in that case.
                if (Array.isArray(encodings) && encodings[0] === "OCMF" &&
                    values.every((value: unknown): value is string => typeof value === "string"))
                {
                    const parsed = await new OCMF(this.chargy).TryToParseOCMFDocuments(values);
                    if (!chargeTransparencyRecord.IsAChargeTransparencyRecord(parsed))
                        error = parsed;
                }
                if (options.isCurrent === undefined || options.isCurrent())
                    options.onError?.(error);
                return false;
            }

            // On the command line there is no display to keep up to date, so
            // the document is verified once, reported, and that is that. Going
            // on to show it would start the live reload of a session nobody is
            // watching - and the timer that keeps would hold the process open
            // long after the answer had been given.
            if (this.appContext.noGUI)
            {
                this.publishLiveLinkVerificationResult(result, meterValues);
                return true;
            }

            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            if(liveState!==undefined){
                if(options?.liveReload===true||options?.recoveredLive!==undefined){
                    try{await checkLivePOISession(this.chargy,new POITrustService(this.trustStore,bundledTrustedPublicKeys),liveState,meterValues?.chargingSessions?.[0],options.signal??new AbortController().signal);}
                    catch(error){options.onError?.({status:chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,message:this.chargy.GetMultilanguageText('poiLiveRejected'),exception:error,certainty:0});return false;}
                    if(detectionGeneration!==this.inputDetectionGeneration||options.isCurrent!==undefined&&!options.isCurrent()||previous!==undefined&&(previous.policyId!==liveState.policyId||previous.evidence!==previousEvidence))return false;
                }
                this.livePOIStates.set(result,liveState);
            }
            this.showChargeTransparencyLiveLink(
                result,
                meterValues,
                options?.liveReload === true
            );
            if (this.appContext.isDebug)
                this.publishLiveLinkVerificationResult(result, meterValues);

            return true;

        }

        if (publicKeyInfo.IsAPublicKey(result) || publicKeyInfo.IsAPublicKeyLookup(result))
        {

            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            this.showPublicKeyInfo(result);

            return true;

        }

        if (simpleURL.IsAURL(result))
        {
            if (options?.prepareUI === false)
            {
                this.inputInfosDiv.style.display = 'none';
                this.errorTextDiv.style.display  = 'none';
            }

            this.showSimpleURL(result);

            return true;
        }

        if (options?.onError !== undefined)
            options.onError(result);
        else
            this.doGlobalError(result);

        return false;

    }

    //#endregion

    //#region showPublicKeyInfo(PublicKeys)

    private showPublicKeyInfo(PublicKeys: publicKeyInfo.IPublicKey|publicKeyInfo.IPublicKeyLookup): void
    {

        const publicKeys                            =  publicKeyInfo.IsAPublicKeyLookup(PublicKeys)
                                                           ? PublicKeys.publicKeys
                                                           : [ PublicKeys ];

        this.currentPublicKeyLookup                 = { publicKeys };
        this.currentChargeTransparencyRecord        = null;
        this.currentChargeTransparencyLiveLink      = null;
        this.currentLiveLinkMeterValues             = null;
        this.currentSimpleURL                       = null;
        this.currentGlobalError                     = null;
     //   this.clearRenderedChargeData();

        this.inputDiv.style.flexDirection           = "column";
        this.aboutScreenDiv.style.display           = "none";
        this.chargingSessionScreenDiv.style.display = "flex";
        this.chargingSessionScreenDiv.innerText     = "";
        this.invalidDataSetsScreenDiv.style.display = "none";
        this.invalidDataSetsScreenDiv.innerText     = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display          = "flex";
        this.exportButtonDiv.style.display          = "none";

        const descriptionDiv       = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id          = "description";
        descriptionDiv.innerText   = this.chargy.GetLocalizedMessage("publicKeyDetailsTitle");

        const publicKeysDiv        = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        publicKeysDiv.id           = "chargingSessions";

        for (const publicKey of publicKeys)
        {
            const publicKeyDiv         = createDiv(publicKeysDiv, "chargingSession");
            publicKeyDiv.classList.add("publicKeyCard");

            const subject              = this.formatPublicKeyValue(publicKey.subject);
            const cardTitleDiv         = publicKeyDiv.appendChild(document.createElement('div'));
            cardTitleDiv.className     = "date";
            cardTitleDiv.innerText     = subject || this.chargy.GetLocalizedMessage("publicKeyLabel");

            const tableDiv             = publicKeyDiv.appendChild(document.createElement('div'));
            tableDiv.className         = "table publicKeyTable";

            const identifier = publicKey["@id"];
            if (typeof identifier === "string" && identifier !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-fingerprint", "publicKeyIdentifierLabel", identifier);

            if (subject !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-user-tag", "publicKeySubjectLabel", subject);

            this.appendPublicKeyInfoRow(tableDiv, "fa-shield-halved", "publicKeyAlgorithmLabel", this.formatPublicKeyValue(publicKey.algorithm));

            if (publicKey.type !== undefined)
                this.appendPublicKeyInfoRow(tableDiv, "fa-key", "publicKeyTypeLabel", this.formatPublicKeyValue(publicKey.type));

            if (typeof publicKey.format === "string" && publicKey.format !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-file-code", "publicKeyFormatLabel", publicKey.format);

            if (publicKey.encoding != null && publicKey.encoding !== "")
                this.appendPublicKeyInfoRow(tableDiv, "fa-code", "publicKeyEncodingLabel", publicKey.encoding);

            if (publicKey.value)
                this.appendPublicKeyInfoRow(tableDiv, "fa-key", "publicKeyValueLabel", publicKey.value, true);

            if (publicKeyInfo.IsAPublicKeyXY(publicKey))
            {
                this.appendPublicKeyInfoRow(tableDiv, "fa-arrows-left-right", "publicKeyXCoordinateLabel", publicKey.x, true);
                this.appendPublicKeyInfoRow(tableDiv, "fa-arrows-up-down", "publicKeyYCoordinateLabel", publicKey.y, true);
            }

            if (publicKey.certainty !== undefined)
            {
                const certainty = publicKey.certainty <= 1
                                      ? Math.round(publicKey.certainty * 100).toString() + " %"
                                      : publicKey.certainty.toString();
                this.appendPublicKeyInfoRow(tableDiv, "fa-circle-check", "publicKeyCertaintyLabel", certainty);
            }

            if (publicKey.signatures !== undefined)
            {
                const signatureText = publicKey.signatures.length === 1
                                          ? this.chargy.GetLocalizedMessage("publicKeyOneSignatureLabel")
                                          : publicKey.signatures.length.toString() + " " + this.chargy.GetLocalizedMessage("publicKeySignaturesLabel");
                this.appendPublicKeyInfoRow(tableDiv, "fa-file-signature", "publicKeySignatureCountLabel", signatureText);
            }
        }

    }

    private appendPublicKeyInfoRow(tableDiv:  HTMLDivElement,
                                   icon:      string,
                                   labelKey:  string,
                                   value:     string,
                                   isKey:     boolean = false): void
    {

        const rowDiv          = tableDiv.appendChild(document.createElement('div'));
        rowDiv.className      = "publicKeyInfo";

        const iconDiv         = rowDiv.appendChild(document.createElement('div'));
        iconDiv.className     = "icon";
        const iconElement     = iconDiv.appendChild(document.createElement('i'));
        iconElement.className = "fas " + icon;

        const textDiv         = rowDiv.appendChild(document.createElement('div'));
        textDiv.className     = "text";

        const labelDiv        = textDiv.appendChild(document.createElement('div'));
        labelDiv.className    = "label";
        labelDiv.innerText    = this.chargy.GetLocalizedMessage(labelKey);

        const valueDiv        = textDiv.appendChild(document.createElement('div'));
        valueDiv.className    = isKey ? "value keyValue" : "value";
        valueDiv.innerText    = value;

    }

    private formatPublicKeyValue(value: unknown): string
    {

        if (typeof value === "string")
            return value;

        if (Array.isArray(value))
            return value.filter(item => typeof item === "string").join(", ");

        if (chargyLib.isObject(value))
        {
            if (chargyLib.isOIDInfo(value))
                return value.name + " (" + value.oid + ")";

            return Object.entries(value)
                         .map(([ key, item ]) => key + ": " + (Array.isArray(item) ? item.join(", ") : String(item)))
                         .join(" · ");
        }

        if (typeof value === "number" || typeof value === "boolean" ||
            typeof value === "bigint" || typeof value === "symbol")
            return String(value);

        return "";

    }

    //#endregion


    private publishVerificationResult(CTR: chargeTransparencyRecord.IChargeTransparencyRecord): void {

        this.electron.setVerificationResult(
            chargyLib.toSessionVerificationResults(
                CTR,
                this.chargy.GetMultilanguageText("No charge transparency records found!")
            )
        );

    }

    /**
     * What a live link amounts to, as the one verification result it has.
     *
     * A live link is one document rather than a list of charging sessions, so
     * there is one result. The verdict is the one the badge would show, built
     * from the same two things: the signatures over the document, and those
     * over the meter values measured so far. That is deliberate - what the
     * window shows for a document, what the command line prints for it and
     * what the HTTP API answers about it must not be three different answers.
     * It also means the live-link reading of a still-running session applies
     * everywhere: a session with no stop value yet is not a defect.
     *
     * The message is for the readers that show one. The HTTP API does not - its
     * rows carry a status and nothing else - and it localizes the status itself,
     * per request, because one renderer serves every language at once.
     */
    private liveLinkVerificationResults(LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                        MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null):
        Array<{ status: chargyInterfaces.SessionVerificationResult; message?: string }> {

        const headline = this.liveLinkSignatureHeadline(LiveLink);

        return [{
            status:   liveLinkVerificationResult(this.liveLinkOverallState(LiveLink, MeterValues)),
            ...(headline !== null ? { message: headline } : {})
        }];

    }

    private publishLiveLinkVerificationResult(LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                              MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null): void {

        this.electron.setVerificationResult(this.liveLinkVerificationResults(LiveLink, MeterValues));

    }


    //#region showSimpleURL(URLInfo)

    private showSimpleURL(URLInfo: simpleURL.IURL): void
    {

        this.currentSimpleURL                       = URLInfo;
        this.currentChargeTransparencyRecord        = null;
        this.currentChargeTransparencyLiveLink      = null;
        this.currentLiveLinkMeterValues             = null;
        this.currentPublicKeyLookup                 = null;
        this.currentGlobalError                     = null;
        this.clearRenderedChargeData();

        this.inputDiv.style.flexDirection           = "column";
        this.aboutScreenDiv.style.display           = "none";
        //this.imprintScreenDiv.style.display         = "none";
        this.chargingSessionScreenDiv.style.display = "flex";
        this.chargingSessionScreenDiv.innerText     = "";
        this.invalidDataSetsScreenDiv.style.display = "none";
        this.invalidDataSetsScreenDiv.innerText     = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display          = "flex";
        this.exportButtonDiv.style.display          = "none";

        const descriptionDiv       = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id          = "description";
        descriptionDiv.innerText   = this.chargy.GetLocalizedMessage("urlDetailsTitle");

        const urlsDiv              = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        urlsDiv.id                 = "chargingSessions";

        const urlDiv               = createDiv(urlsDiv, "chargingSession");
        urlDiv.classList.add("publicKeyCard");

        const cardTitleDiv         = urlDiv.appendChild(document.createElement('div'));
        cardTitleDiv.className     = "date";
        cardTitleDiv.innerText     = this.chargy.GetLocalizedMessage("urlLabel");

        const tableDiv             = urlDiv.appendChild(document.createElement('div'));
        tableDiv.className         = "table publicKeyTable";

        this.appendPublicKeyInfoRow(tableDiv, "fa-globe", "urlContextLabel", URLInfo["@context"]);
        this.appendPublicKeyInfoRow(tableDiv, "fa-link",  "urlAddressLabel", URLInfo.url, true);

        if (URLInfo.method !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-right-left", "urlMethodLabel", URLInfo.method);

        if (URLInfo.acceptType !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-file-arrow-down", "urlAcceptTypeLabel", URLInfo.acceptType);

        if (URLInfo.actions !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-bolt", "urlActionsLabel", URLInfo.actions.join(", "));

        if (URLInfo.serviceTypes !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-gears", "urlServiceTypesLabel", URLInfo.serviceTypes.join(", "));

        if (URLInfo.serviceData !== undefined)
            this.appendPublicKeyInfoRow(tableDiv, "fa-code", "urlServiceDataLabel", JSON.stringify(URLInfo.serviceData, null, 2), true);

    }

    //#endregion

    //#region showChargeTransparencyLiveLink(LiveLink, MeterValues)

    private showChargeTransparencyLiveLink(LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                           MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null = null,
                                           preservePollState: boolean = false) : void
    {

        const previousMapLocation: L.LatLng|undefined = this.currentChargeTransparencyLiveLink != null &&
                                                       this.markers.length === 1
                                                           ? (this.markers[0] as L.Marker).getLatLng()
                                                           : undefined;

        if (!preservePollState && this.currentChargeTransparencyLiveLink !== LiveLink)
        {
            this.liveLinkPollResult          = null;
            this.liveLinkLastSuccessfulFetch = null;
            this.liveLinkLastAppliedUpdate   = null;
        }

        if (this.currentChargeTransparencyLiveLink !== LiveLink)
            this.measurementValuesViewMode           = "measurements";

        this.currentChargeTransparencyLiveLink       = LiveLink;
        this.currentLiveLinkMeterValues              = MeterValues;
        this.currentChargeTransparencyRecord         = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;
        this.currentGlobalError                      = null;
        this.clearRenderedChargeData();

        this.inputDiv.style.flexDirection            = "column";
        this.aboutScreenDiv.style.display            = "none";
        this.settingsScreenDiv.style.display         = "none";
        this.chargingSessionScreenDiv.style.display  = "flex";
        this.chargingSessionScreenDiv.innerText      = "";
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display           = "flex";
        this.exportButtonDiv.style.display           = "none";

        const descriptionDiv       = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id          = "description";
        descriptionDiv.innerText   = this.chargy.GetLocalizedText(LiveLink.description) ?? "Charge Transparency Live-Link";

        if (LiveLink.created !== "")
        {
            const timestampDiv     = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            timestampDiv.id        = "begin";
            timestampDiv.className = "dates";
            timestampDiv.innerText = this.chargy.GetLocalizedMessage("Timestamp") + " " + chargyLib.time2human(LiveLink.created);
        }

        const liveLinksDiv         = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        liveLinksDiv.id            = "chargingSessions";

        const liveLinkDiv          = createDiv(liveLinksDiv, "chargingSession");
        liveLinkDiv.classList.add("chargeTransparencyLiveLink");

        //#region What the live link knows about its charging session

        // A live link describes exactly one charging session, so it carries
        // single objects where a charge transparency record carries lists. The
        // document names its charging station, its operator and its contract,
        // so those are read through the interface.
        //
        // The station's single "EVSE" with its single "connector" is not what
        // IChargingStation describes - that one knows the lists of a charge
        // transparency record - so those two are read untyped, exactly as
        // ChargyCore reads them when it collects the meter value keys.
        const chargingStation      = LiveLink.chargingStation;
        const evse                 = chargyLib.asJSONObject(chargyLib.asJSONObject(chargingStation)?.["EVSE"]);
        const connector            = chargyLib.asJSONObject(evse?.["connector"]);
        const contract             = LiveLink.contract;
        const geoLocation          = chargingStation?.geoLocation;

        const chargingSession      = MeterValues?.chargingSessions?.[0];
        const measurement          = chargingSession?.measurements?.[0];
        const measurementValues    = measurement != null
                                         ? this.distinctValuesInTimeOrder(measurement.values)
                                         : [];
        const firstValue           = measurementValues[0];
        const lastValue            = measurementValues[measurementValues.length - 1];

        //#endregion

        // When the charging session began. Where a finished session also shows
        // when it ended, a live link cannot: it has not ended yet.
        if (chargingSession?.begin != null)
        {
            const dateDiv          = liveLinkDiv.appendChild(document.createElement('div'));
            dateDiv.className      = "date";
            dateDiv.textContent    = chargyLib.time2human(chargingSession.begin);
        }

        const tableDiv             = liveLinkDiv.appendChild(document.createElement('div'));
        tableDiv.className         = "table";

        // How long it has been charging and how much energy the meter has seen
        // so far: the same two lines a finished charging session shows here.
        if (measurement != null && firstValue != null && lastValue != null)
        {

            const elapsed = chargyLib.parseUTC(lastValue. timestamp).valueOf() -
                            chargyLib.parseUTC(firstValue.timestamp).valueOf();

            const energy  = this.getMeasurementValueInKWh(measurement, lastValue).
                                 minus(this.getMeasurementValueInKWh(measurement, firstValue));

            this.appendLiveLinkInfoRow(
                tableDiv,
                "productInfos",
                "fas fa-chart-pie",
                [
                    elapsed > 0
                        ? this.chargy.GetLocalizedMessage("chargingDurationLabel") + " " + this.formatChargingDuration(elapsed)
                        : "",
                    chargyLib.measurementName2human(measurement.name) + " " +
                        parseFloat(energy.toFixed(10)).toString() + " kWh"
                ].filter(line => line !== "").join("\n")
            );

        }

        const contractId           = contract?.["@id"];

        if (contractId != null && contractId !== "")
            this.appendLiveLinkInfoRow(
                tableDiv,
                "contractInfos",
                "fas fa-id-card",
                contractId
            );

        const evseId               = chargyLib.asString(evse?.["@id"]);
        const connectorText        = connector == null
                                         ? ""
                                         : [
                                               chargyLib.asString(connector["standard"]),
                                               chargyLib.asString(connector["format"]),
                                               chargyLib.asString(connector["powerType"]),
                                               chargyLib.asString(connector["maxPower"])
                                           ].filter(value => value != null && value !== "").join(", ");

        if ((evseId != null && evseId !== "") || connectorText !== "")
            this.appendLiveLinkInfoRow(
                tableDiv,
                "chargingStationInfos",
                "fas fa-charging-station",
                [ evseId ?? "", connectorText ].filter(line => line !== "").join("\n")
            );

        const latitude             = geoLocation?.lat;
        const longitude            = geoLocation?.lng;

        if (typeof latitude  === "number" && Number.isFinite(latitude)  && Math.abs(latitude)  <= 90 &&
            typeof longitude === "number" && Number.isFinite(longitude) && Math.abs(longitude) <= 180)
        {
            this.appendLiveLinkInfoRow(
                tableDiv,
                "locationInfos",
                "fas fa-map-marker-alt",
                "Position " + latitude.toString() + ", " + longitude.toString()
            );

            // This marker represents the station's location, independently of
            // whether the live link already contains verifiable meter values.
            const marker = L.marker([latitude, longitude]);
            const popup  = document.createElement('div');
            popup.textContent = this.chargy.GetLocalizedText(chargingStation?.description) ??
                                chargingStation?.["@id"] ?? "Position " + latitude.toString() + ", " + longitude.toString();
            marker.bindPopup(popup).addTo(this.map);
            this.markers.push(marker);

            // Keep the user's zoom and pan when a poll or language change
            // redraws the same location; move to a newly supplied location.
            if (previousMapLocation?.lat !== latitude || previousMapLocation.lng !== longitude)
                this.map.setView([latitude, longitude], 16);
        }
        else
            this.map.setView([0, 0], 1);

        const transports = this.liveLinkTransports(LiveLink);

        if (transports.length > 0)
        {
            const transportsDiv = document.createElement('div');
            transportsDiv.className = "liveLinkTransports";

            for (const transport of transports)
                transportsDiv.appendChild(this.createLiveLinkTransportDiv(transport));

            this.appendLiveLinkInfoRow(
                tableDiv,
                "transportInfos",
                "fas fa-satellite-dish",
                transportsDiv
            );
        }

        //#region Whether live reloading is active, blocked or waiting for consent

        // Only when there is something to reload: an https transport - one
        // without a refresh period of its own is polled at the format's
        // default, so it reloads too. Filled in asynchronously, once conf,
        // store or the user have spoken.
        if (transports.some(transport => transport.type === "https"))
        {

            const trustContentDiv         = document.createElement('div');

            this.liveLinkTrustContentDiv  = trustContentDiv;
            this.liveLinkTrustRowDiv      = this.appendLiveLinkInfoRow(
                                                tableDiv,
                                                "trustInfos",
                                                "fas fa-shield-alt",
                                                trustContentDiv
                                            );

            this.liveLinkTrustRowDiv.style.display = "none";

            this.liveLinkPollContentDiv = document.createElement('div');
            this.appendLiveLinkInfoRow(tableDiv, "pollInfos", "fas fa-arrows-rotate", this.liveLinkPollContentDiv);
            this.renderLiveLinkPollStatus();

        }

        //#endregion

        // Images no longer hang off the document itself: they belong to
        // whoever they show - the operator's logo, the station's photo - and
        // are read from there, the operator first.
        const imageURLs = [
                              ...(LiveLink.chargingStationOperator?.imageURLs ?? []),
                              ...(chargingStation?.imageURLs                  ?? [])
                          ].filter(imageURL => typeof imageURL === "string" && imageURL !== "");

        if (imageURLs.length > 0)
        {
            const imagesDiv = document.createElement('div');

            for (const imageURL of imageURLs)
                imagesDiv.appendChild(this.createLiveLinkAnchor(imageURL, imageURL));

            this.appendLiveLinkInfoRow(
                tableDiv,
                "imageInfos",
                "fas fa-image",
                imagesDiv
            );
        }

        // The operator's signatures over the document itself, and whether they
        // checked out. This belongs directly under the transports and the trust
        // row, because it is what says how much those URLs are worth: they are
        // only the operator's if the signature covering them verifies.
        this.appendLiveLinkSignatureRow(tableDiv, LiveLink);

        // And the verdict over all of it, in the corner of the card - the same
        // badge a charge transparency record carries.
        this.appendLiveLinkVerificationStatus(liveLinkDiv, LiveLink, MeterValues);
        if (chargingSession === undefined && this.hasSessionPOIContext(LiveLink)) {
            try {
                const evseId = liveEVSEId(chargyLib.asJSONObject(LiveLink.chargingStation));
                if (typeof LiveLink['@id'] !== 'string') throw new Error('Missing live session identity');
                this.mountSessionPOI(this.detailedInfosDiv, LiveLink, evseId, LiveLink['@id'], 1);
            }
            catch (error) { this.showSessionPOIError(this.detailedInfosDiv, error); }
        }

        //#region Show the signed meter values the live link already carries

        // Every single meter value, on the right, exactly like those of a
        // finished session: one that arrived a moment ago is read and verified
        // just like one from an archive. A live link describes a single
        // charging session, so there is no session list to choose from and the
        // details are shown right away.
        if (chargingSession != null)
        {
            chargingSession.ctr = MeterValues ?? undefined;
            this.showChargingSessionDetails(chargingSession);
        }

        //#endregion

        this.startLiveLinkRefresh(LiveLink);

    }

    //#region Reloading a live link

    // A live link points at a charging session that is still running, so an
    // https transport may say how often to ask for the document again. Every
    // "refresh" seconds it is fetched in the background: a newer document is
    // processed and displayed like any other, the same one changes nothing.
    //
    // Neither does a request that fails. The transports belong to the operator,
    // and a station that is unreachable for a while must not take a document
    // that was loaded successfully off the screen.
    private startLiveLinkRefresh(LiveLink:    chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                 reconsider:  boolean = false): void
    {

        // stopLiveLinkRefresh() bumps the generation, so any prepare or poll
        // still suspended from a previous start abandons itself the moment it
        // resumes: no second timer chain, and no re-arm after the view has
        // moved on or a decision was revoked.
        this.stopLiveLinkRefresh();

        this.renderLiveLinkPollStatus();

        void this.prepareLiveLinkRefresh(LiveLink, this.liveLinkRefreshGeneration, reconsider);

    }

    // Whether the refresh started by this generation is still the one that
    // should be running: the document has not been replaced, and no newer
    // start has superseded it.
    private isLiveLinkRefreshCurrent(LiveLink:    chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                     generation:  number): boolean
    {
        return this.currentChargeTransparencyLiveLink === LiveLink &&
               this.liveLinkRefreshGeneration         === generation;
    }

    // When reconsider is set, the origins the user has already decided are
    // offered again alongside any still-unknown ones - each with its current
    // choice pre-selected - so "change" reopens the question without first
    // throwing the existing answer away. Dismissing the dialog then keeps
    // every decision exactly as it was.
    private async prepareLiveLinkRefresh(LiveLink:    chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                         generation:  number,
                                         reconsider:  boolean = false): Promise<void>
    {

        const transport = this.liveLinkTransports(LiveLink).find(
                              (candidate): candidate is chargeTransparencyLiveLink.TransportHTTPS =>
                                  candidate.type === "https"
                          );

        if (transport === undefined)
            return;

        // An https transport is there to be asked, so a document that names one
        // without saying how often is still polled - at the default period.
        // Only a value that is no period at all falls back to it; a value that
        // is one is clamped just below.
        const refresh       = typeof transport.refresh === "number" &&
                              Number.isFinite(transport.refresh)    &&
                              transport.refresh > 0
                                  ? transport.refresh
                                  : chargeTransparencyLiveLink.defaultRefreshSeconds;

        // What the document wants sent along with every poll of this transport,
        // and only of this transport: the headers belong to the endpoints it
        // names, not to any other transport's. Read once here - what a value
        // provider computes is read again before every single request.
        const customHeaders = customRequestHeaders(transport.customHeaders);

        // Whatever the document says, a reloading client hammers no one: a
        // viral QR code must not turn every phone that scans it into a flood,
        // and an enormous value must not overflow the timer delay into an
        // immediate loop at the other end of the range.
        const refreshSeconds = Math.min(Math.max(refresh, minimumRefreshSeconds), maximumRefreshSeconds);

        // A live link is a document from outside and may name any URL at all,
        // so its URLs are a trust question. It is answered in tiers: what the
        // installation allowed in "externalURLs.conf" - the same rule that
        // governs deep link verification URLs - and the installation's own
        // origin need no consent; everything else needs the user's, given
        // once per origin and remembered: trust on first use.
        //
        // Unless the installation is in strict mode: then only the listed
        // prefixes and the own origin are ever reloaded, and nothing else is
        // offered. A self-hosting operator that lists its own servers wants
        // this, so its drivers are never asked a trust question they cannot
        // judge.
        const configText     = await this.loadExternalURLConfigText().catch(() => "");
        const rules          = this.parseExternalURLConfig(configText);
        const strictMode     = parseExternalURLConfigMode(configText) === "strict";
        const appIsLoopback  = isLoopbackHost(window.location.hostname);
        const trustedOrigins = this.loadTrustedOrigins();
        const targets        = new Array<LiveLinkPollTarget>();

        // The origins to put to the user, each with the URLs seen for it. On a
        // first ask this holds only the unknown ones; when reconsidering it
        // also holds the already-decided ones, and currentChoice remembers what
        // each was so the dialog can pre-select it.
        const askByOrigin    = new Map<string, Array<URL>>();
        const currentChoice  = new Map<string, LiveLinkOriginChoice>();

        // The origins whose remembered decision actually decided something
        // here: expiry runs on disuse, so every application of a decision
        // restarts its clock.
        const usedOrigins    = new Set<string>();

        const enqueueForAsk  = (origin: string, url: URL, choice?: LiveLinkOriginChoice): void => {

            const urls = askByOrigin.get(origin);

            if (urls !== undefined)
                urls.push(url);
            else
                askByOrigin.set(origin, [ url ]);

            if (choice !== undefined && !currentChoice.has(origin))
                currentChoice.set(origin, choice);

        };

        // The tier the trust row shows is decided by which sources are in play,
        // not by the order the URLs happen to appear in the document: a
        // user-approved origin is worth a Change button even when it sits next
        // to one the installation pre-approved. Installation-only is the
        // fallthrough, so it needs no flag of its own.
        let   hasSession      = false;
        let   hasAlways       = false;
        let   alwaysSince:    string | undefined;
        let   denied          = false;

        for (const url of this.liveLinkTransportURLs(transport))
        {

            let transportURL: URL;

            try
            {
                transportURL = new URL(url, window.location.href);
            }
            catch
            {
                continue;
            }

            // The scheme is decided before any trust tier, and no tier may
            // waive it: an externalURLs.conf prefix and the installation's own
            // origin both skip the structural rules below, and neither of them
            // gets to send a poll in the clear. Only a run that was told to
            // allow http:// does.
            const protocolProblem = transportProtocolProblem(transportURL, appIsLoopback, this.transportAllowances);

            if (protocolProblem !== null)
            {
                console.log("Not reloading this charge transparency live link from '" + transportURL.origin + "': " + protocolProblem + ".");
                continue;
            }

            const rule = this.findExternalURLRule(transportURL, rules);

            if (rule !== null)
            {
                targets.push({ url: transportURL, maxPayloadBytes: rule.maxPayloadBytes, prefix: rule.prefix });
                continue;
            }

            // The installation asking itself is not a trust question.
            if (transportURL.origin === window.location.origin)
            {
                targets.push({ url: transportURL, maxPayloadBytes: defaultTrustedPayloadBytes });
                continue;
            }

            // Strict mode stops here: an origin the installation did not list is
            // neither offered to the user nor polled, and a decision a user may
            // have made in some earlier, non-strict session is not honoured
            // either - the deployment behaves the same in every browser.
            if (strictMode)
            {
                console.log("Not reloading this charge transparency live link from '" + transportURL.origin + "': strict mode allows only the origins listed in externalURLs.conf.");
                continue;
            }

            // The structural rules come before any consent: what fails them
            // is not even asked about.
            const problem = pollTargetProblem(transportURL, appIsLoopback, this.transportAllowances);

            if (problem !== null)
            {
                console.log("Not reloading this charge transparency live link from '" + transportURL.origin + "': " + problem + ".");
                continue;
            }

            if (this.liveLinkSessionAllowedOrigins.has(transportURL.origin))
            {
                if (reconsider)
                {
                    enqueueForAsk(transportURL.origin, transportURL, "once");
                    continue;
                }
                targets.push({ url: transportURL, maxPayloadBytes: defaultTrustedPayloadBytes });
                hasSession = true;
                continue;
            }

            const remembered = findTrustedOrigin(trustedOrigins, transportURL.origin);

            if (remembered?.decision === "allow")
            {
                if (reconsider)
                {
                    enqueueForAsk(transportURL.origin, transportURL, "always");
                    continue;
                }
                targets.push({ url: transportURL, maxPayloadBytes: defaultTrustedPayloadBytes });
                hasAlways    = true;
                alwaysSince ??= remembered.since;
                usedOrigins.add(transportURL.origin);
                continue;
            }

            if (remembered?.decision === "deny")
            {
                if (reconsider)
                {
                    enqueueForAsk(transportURL.origin, transportURL, "deny");
                    continue;
                }
                denied = true;
                usedOrigins.add(transportURL.origin);
                continue;
            }

            enqueueForAsk(transportURL.origin, transportURL);

        }

        //#region Using a decision restarts its idle-expiry clock

        if (usedOrigins.size > 0)
        {

            const nowDate = new Date();
            let   touched = false;

            for (const origin of usedOrigins)
                touched = touchTrustedOrigin(trustedOrigins, origin, nowDate) || touched;

            // A use is persisted no more than hourly, so a live link that
            // reloads every few seconds does not churn the storage.
            if (touched)
                this.saveTrustedOrigins(trustedOrigins);

        }

        //#endregion

        //#region Ask about the unknown origins, before any request goes out

        let   anyUndecided = false;

        if (askByOrigin.size > 0 &&
            this.isLiveLinkRefreshCurrent(LiveLink, generation))
        {

            const decisions = await this.askForLiveLinkTrust(
                                        LiveLink,
                                        Array.from(askByOrigin.keys()),
                                        reconsider ? currentChoice : undefined
                                    );

            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                return;

            const now            = new Date().toISOString();
            const stored         = this.loadTrustedOrigins();
            const alwaysOrigins  = new Array<{ origin: string, urls: Array<URL>, since: string }>();
            const sessionOrigins = new Array<{ origin: string, urls: Array<URL> }>();
            let   storeChanged   = false;

            // The label an entry is filed under in the settings: the operator
            // name the user just saw in the consent dialog. The origins
            // themselves are stored hashed, so this is all the settings screen
            // will have to show.
            const operatorLabel  = sanitizeTrustLabel(chargyLib.asJSONObject(LiveLink["chargingStationOperator"])?.["name"]);

            for (const [ origin, urls ] of askByOrigin)
            {

                switch (decisions.get(origin))
                {

                    case "once":
                        // Session-only: an earlier "always" or "deny" for this
                        // origin is dropped so nothing about it stays remembered.
                        if (removeTrustedOrigin(stored, origin))
                            storeChanged = true;
                        sessionOrigins.push({ origin, urls });
                        break;

                    case "always":
                        // Persisted below in one write; the targets are added
                        // afterwards so the row can tell "always" from the
                        // "this session only" fallback if the write fails.
                        //
                        // A decision that has not changed is not rewritten at
                        // all: the entry keeps its salt, its label and its
                        // date. Rewriting would let any document that names an
                        // already-trusted origin replace the label the user
                        // originally consented under, and a fresh salt on every
                        // confirmation would tell two snapshots of the store
                        // apart by mere re-confirmation activity.
                        {
                            const existing = findTrustedOrigin(stored, origin);

                            if (existing?.decision === "allow")
                            {
                                storeChanged = touchTrustedOrigin(stored, origin, new Date()) || storeChanged;
                                alwaysOrigins.push({ origin, urls, since: existing.since });
                            }

                            else
                            {
                                const entry  = upsertTrustedOrigin(stored, origin, "allow", trustLabelForOrigin(operatorLabel, origin), now);
                                storeChanged = true;
                                alwaysOrigins.push({ origin, urls, since: entry.since });
                            }
                        }
                        break;

                    case "deny":
                        if (findTrustedOrigin(stored, origin)?.decision !== "deny")
                        {
                            upsertTrustedOrigin(stored, origin, "deny", trustLabelForOrigin(operatorLabel, origin), now);
                            storeChanged = true;
                        }
                        else
                            storeChanged = touchTrustedOrigin(stored, origin, new Date()) || storeChanged;
                        denied = true;
                        // A session grant made earlier must not keep the origin
                        // pollable after it has just been blocked.
                        this.liveLinkSessionAllowedOrigins.delete(origin);
                        break;

                    default:
                        // Left undecided: not remembered, not polled this time,
                        // but still offerable through the trust row.
                        anyUndecided = true;
                        break;

                }

            }

            const persisted = storeChanged ? this.saveTrustedOrigins(stored) : true;

            for (const { origin, urls } of sessionOrigins)
            {
                this.liveLinkSessionAllowedOrigins.add(origin);
                hasSession = true;
                for (const url of urls)
                    targets.push({ url: url, maxPayloadBytes: defaultTrustedPayloadBytes });
            }

            for (const { origin, urls, since } of alwaysOrigins)
            {

                // If the write did not stick, the honest tier for this origin
                // is "this session only" - which is exactly how it will behave.
                if (persisted)
                {
                    // A session grant would shadow the stored "always" on the
                    // next prepare (session is checked first), so it is cleared
                    // once the origin is remembered for good.
                    this.liveLinkSessionAllowedOrigins.delete(origin);
                    hasAlways    = true;
                    alwaysSince ??= since;
                }
                else
                {
                    this.liveLinkSessionAllowedOrigins.add(origin);
                    hasSession = true;
                }

                for (const url of urls)
                    targets.push({ url: url, maxPayloadBytes: defaultTrustedPayloadBytes });

            }

        }

        //#endregion

        if (targets.length === 0)
        {

            // Something still offerable outranks a dead end: a user who
            // dismissed can decide later, where nothing pollable never becomes
            // pollable.
            this.updateLiveLinkTrustRow(LiveLink, anyUndecided ? { kind: "ask" }
                                                : denied        ? { kind: "denied" }
                                                :                 { kind: "unavailable" });

            if (!denied && !anyUndecided)
                console.log("Not reloading this charge transparency live link: none of the URLs of its https transport may be polled.");

            return;

        }

        if      (hasAlways)   this.updateLiveLinkTrustRow(LiveLink, { kind: "always", since: alwaysSince });
        else if (hasSession)  this.updateLiveLinkTrustRow(LiveLink, { kind: "session" });
        else                  this.updateLiveLinkTrustRow(LiveLink, { kind: "installation" });

        // A timer that fires after the view has moved on, or after a newer
        // start has superseded this one, does nothing and schedules no
        // successor.
        const poll      = async (): Promise<void> => {

            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation) || this.liveLinkPolling)
                return;

            if (this.liveLinkRefreshTimer !== null)
                clearTimeout(this.liveLinkRefreshTimer);
            this.liveLinkRefreshTimer = null;
            this.liveLinkNextAttemptAt = null;
            this.liveLinkPolling = true;
            const controller = new AbortController();
            this.liveLinkRequestController = controller;
            this.renderLiveLinkPollStatus();

            try
            {
                const result = await this.reloadLiveLink(LiveLink, targets, customHeaders, generation, controller.signal);
                if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
                    this.liveLinkPollResult = result;
            }
            catch
            {
                if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
                    this.liveLinkPollResult = { kind: "failed", failures: [{ kind: "conversion", origin: targets[0]?.url.origin ?? "" }] };
            }

            if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
            {
                this.liveLinkPolling = false;
                this.liveLinkRequestController = null;
                this.liveLinkNextAttemptAt = new Date(Date.now() + refreshSeconds * 1000);
                this.liveLinkRefreshTimer = setTimeout(() => void poll(), refreshSeconds * 1000);
                this.renderLiveLinkPollStatus();
            }

        };

        if (this.isLiveLinkRefreshCurrent(LiveLink, generation))
        {
            this.liveLinkRetry = poll;
            this.liveLinkNextAttemptAt = new Date(Date.now() + refreshSeconds * 1000);
            this.liveLinkRefreshTimer = setTimeout(() => void poll(), refreshSeconds * 1000);
            this.renderLiveLinkPollStatus();
        }

    }

    //#region The remembered decisions

    private liveLinkFailureText(failure: LiveLinkPollFailure): string
    {
        switch (failure.kind)
        {
            case "network":    return this.chargy.GetLocalizedMessage("livePollNetworkError");
            case "timeout":    return this.chargy.GetLocalizedMessage("livePollTimeout");
            case "http":       return this.chargy.GetLocalizedMessageWithParameter("livePollHTTPError", failure.httpStatus ?? "?") +
                                      (failure.httpStatus === 401 ? " – " + this.chargy.GetLocalizedMessage("livePollUnauthorized")
                                       : failure.httpStatus === 403 ? " – " + this.chargy.GetLocalizedMessage("livePollForbidden") : "");
            case "read":       return this.chargy.GetLocalizedMessage("livePollReadError");
            case "size":       return this.chargy.GetLocalizedMessage("livePollSizeError");
            case "json":       return this.chargy.GetLocalizedMessage("livePollJSONError");
            case "document":   return this.chargy.GetLocalizedMessage("livePollDocumentError");
            case "conversion": return this.chargy.GetLocalizedMessage("livePollConversionError");
        }
    }

    private renderLiveLinkPollStatus(): void
    {
        const content = this.liveLinkPollContentDiv;
        if (content === null)
            return;

        const row = content.closest<HTMLElement>(".pollInfos");
        if (row !== null)
            row.style.display = this.liveLinkRetry !== null || this.liveLinkPolling ? "" : "none";

        const detailsOpen = content.querySelector("details")?.open ?? false;
        const result = this.liveLinkPollResult;
        const failure = result?.kind === "failed" ? result.failures[0] : undefined;
        content.className = "liveLinkPollStatus" + (failure !== undefined && !this.liveLinkPolling ? " warning" : "");
        const status = content.querySelector<HTMLDivElement>(".pollStatus") ?? createDiv(content, "pollStatus");
        status.setAttribute("role", "status");
        status.setAttribute("aria-live", this.liveLinkPolling ? "off" : "polite");
        const statusText = this.liveLinkPolling
                                 ? this.chargy.GetLocalizedMessage("livePollLoading")
                                 : failure !== undefined
                                       ? this.liveLinkFailureText(failure)
                                       : this.chargy.GetLocalizedMessage(result?.kind === "updated" ? "livePollUpdated"
                                                                         : result?.kind === "unchanged" ? "livePollUnchanged"
                                                                         : "livePollWaiting");
        if (status.textContent !== statusText)
            status.textContent = statusText;

        const metadata = content.querySelector<HTMLDivElement>(".pollMetadata") ?? createDiv(content, "pollMetadata");
        const time = (date: Date): string => date.toLocaleString(this.UILanguage);
        const entries = [this.chargy.GetLocalizedMessage("livePollLastFetch") + ": " +
                            (this.liveLinkLastSuccessfulFetch !== null ? time(this.liveLinkLastSuccessfulFetch)
                                                                      : this.chargy.GetLocalizedMessage("livePollNever"))];
        if (this.liveLinkLastAppliedUpdate !== null)
            entries.push(this.chargy.GetLocalizedMessage("livePollLastUpdate") + ": " + time(this.liveLinkLastAppliedUpdate));
        if (this.liveLinkNextAttemptAt !== null)
            entries.push(this.chargy.GetLocalizedMessage("livePollNextAttempt") + ": " + this.liveLinkNextAttemptAt.toLocaleTimeString(this.UILanguage));
        metadata.textContent = entries.join(" · ");

        const actions = content.querySelector<HTMLDivElement>(".pollActions") ?? createDiv(content, "pollActions");
        const retry = actions.querySelector<HTMLButtonElement>(".liveLinkRetry") ?? actions.appendChild(document.createElement("button"));
        retry.type = "button";
        retry.className = "liveLinkRetry";
        retry.textContent = this.chargy.GetLocalizedMessage("livePollRetry");
        retry.disabled = this.liveLinkPolling || this.liveLinkRetry === null;
        retry.onclick = (): void => { if (this.liveLinkRetry !== null) void this.liveLinkRetry(); };

        actions.querySelector("details")?.remove();
        if (result !== null)
        {
            const details = actions.appendChild(document.createElement("details"));
            details.open = detailsOpen;
            const summary = details.appendChild(document.createElement("summary"));
            summary.textContent = this.chargy.GetLocalizedMessage("livePollDetails");
            if (result.kind === "failed")
            {
                for (const item of result.failures)
                {
                    const entry = details.appendChild(document.createElement("div"));
                    entry.textContent = item.origin + " — " + this.liveLinkFailureText(item) +
                                        (item.detail !== undefined ? " " + item.detail : "");
                }
                if (result.failures.some(item => item.kind === "network"))
                {
                    const hint = details.appendChild(document.createElement("p"));
                    hint.textContent = this.chargy.GetLocalizedMessage("livePollNetworkHint");
                }
            }
            else
            {
                const entry = details.appendChild(document.createElement("div"));
                entry.textContent = result.origin + " — " + this.chargy.GetLocalizedMessage("livePollReceived");
                if (result.kind === "unchanged")
                {
                    const hint = details.appendChild(document.createElement("p"));
                    hint.textContent = this.chargy.GetLocalizedMessage("livePollUnchangedHint");
                }
            }
        }
    }

    private static readonly trustedOriginsStorageKey = "chargyLiveLinkTrustedOrigins";

    private loadTrustedOrigins(): ITrustedOriginsStore
    {

        try
        {

            const raw     = localStorage.getItem(ChargyApp.trustedOriginsStorageKey);
            const store   = parseTrustedOriginsStore(raw);

            // Every load is also the moment expired decisions actually go: a
            // pruned entry is written back right away, so it does not linger
            // in storage until the next decision happens to be saved.
            const pruned  = pruneExpiredTrustedOrigins(store, new Date());

            // And whatever is stored that is not exactly the parsed store is
            // rewritten as the parsed store. This is what actually deletes the
            // plain text origins an earlier version kept under this very key:
            // they parse as an empty store, and leaving the old bytes behind
            // would preserve forever precisely what the hashing is for.
            if (pruned || (raw !== null && raw !== serializeTrustedOriginsStore(store)))
                this.saveTrustedOrigins(store);

            return store;

        }
        catch
        {
            // A browser that refuses storage simply asks again next time.
            return emptyTrustedOriginsStore();
        }

    }

    // Returns whether the decisions were actually persisted. A browser that
    // refuses storage (private mode, quota, blocked cookies) is no worse than
    // a repeated question - but the caller must not then claim the decision was
    // remembered, so the failure is reported rather than swallowed.
    private saveTrustedOrigins(store: ITrustedOriginsStore): boolean
    {

        try
        {
            localStorage.setItem(ChargyApp.trustedOriginsStorageKey, serializeTrustedOriginsStore(store));
            return true;
        }
        catch
        {
            return false;
        }

    }

    //#endregion

    //#region The trust dialog

    // Asks about each unknown origin on its own row, so a document cannot make
    // one "allow" carry an origin the user did not mean to trust: allowing the
    // operator's server it recognises does not silently allow an attacker's
    // server listed beside it. Resolves once every origin has a decision, or
    // earlier if the user dismisses - undecided origins are then absent from
    // the result and polled by no one.
    private async askForLiveLinkTrust(LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                      origins:   Array<string>,
                                      current?:  Map<string, LiveLinkOriginChoice>): Promise<Map<string, LiveLinkOriginChoice>>
    {

        this.closeLiveLinkTrustDialog();

        const description = this.chargy.GetLocalizedText(LiveLink.description);
        const operator    = chargyLib.asString(chargyLib.asJSONObject(LiveLink["chargingStationOperator"])?.["name"]);

        this.liveLinkTrustDocumentDiv.innerText = [
                                                      description ?? chargyLib.asString(LiveLink["@id"]) ?? "",
                                                      operator    ?? ""
                                                  ].filter(line => line !== "").join(" · ");

        // Reconsidering ("change") seeds every origin with its current choice,
        // so the dialog opens already decided and only what the user actually
        // changes is changed. A first ask starts blank and every origin has to
        // be answered.
        const decisions     = new Map<string, LiveLinkOriginChoice>(current);
        const undecided     = new Set<string>(origins.filter(origin => !decisions.has(origin)));

        this.liveLinkTrustDecisions             = decisions;
        this.liveLinkTrustOriginsDiv.innerText  = "";

        for (const origin of origins)
        {

            const rowDiv        = createDiv(this.liveLinkTrustOriginsDiv, "trustOrigin");
            createDiv(rowDiv, "origin", origin);
            const buttonsDiv    = createDiv(rowDiv, "trustOriginButtons");

            const chosen        = decisions.get(origin);

            const addButton     = (labelKey: string, choice: LiveLinkOriginChoice): void => {

                const button      = buttonsDiv.appendChild(document.createElement('button'));
                button.className  = "trustChoice " + choice + (choice === chosen ? " chosen" : "");
                button.innerText  = this.chargy.GetLocalizedMessage(labelKey);
                button.onclick    = (): void => {

                    decisions.set(origin, choice);
                    undecided.delete(origin);

                    for (const sibling of Array.from(buttonsDiv.children))
                        sibling.classList.toggle("chosen", sibling === button);

                    rowDiv.classList.add("decided");

                    // Answering the last still-open origin closes the dialog and
                    // the awaiting caller applies every choice - a clicked button
                    // ends the dialog, as one expects. Reconsidering pre-answers
                    // every origin, so the first click closes; the pre-filled
                    // decisions make that close apply the current choice to
                    // anything left untouched, so nothing is lost.
                    if (undecided.size === 0)
                        this.resolveLiveLinkTrust();

                };

            };

            addButton("allowOnceLabel",   "once");
            addButton("allowAlwaysLabel", "always");
            addButton("doNotAllowLabel",  "deny");

            if (chosen !== undefined)
                rowDiv.classList.add("decided");

        }

        this.liveLinkTrustDialogDiv.style.display = 'block';

        return new Promise(resolve => {
            this.liveLinkTrustResolve = resolve;
        });

    }

    private resolveLiveLinkTrust(): void
    {

        const resolve   = this.liveLinkTrustResolve;
        const decisions = this.liveLinkTrustDecisions ?? new Map<string, LiveLinkOriginChoice>();

        this.liveLinkTrustResolve                 = null;
        this.liveLinkTrustDecisions               = null;
        this.liveLinkTrustDialogDiv.style.display = 'none';

        resolve?.(decisions);

    }

    // Loading another document while the dialog is open counts as no further
    // answer: whatever was decided so far is delivered, and whoever awaits the
    // dialog sees the view has moved on.
    private closeLiveLinkTrustDialog(): void
    {
        if (this.liveLinkTrustResolve !== null)
            this.resolveLiveLinkTrust();
    }

    //#endregion

    //#region The trust row under the live link

    private updateLiveLinkTrustRow(LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                   state:     LiveLinkTrustState): void
    {

        const rowDiv     = this.liveLinkTrustRowDiv;
        const contentDiv = this.liveLinkTrustContentDiv;

        if (rowDiv === null || contentDiv === null || this.currentChargeTransparencyLiveLink !== LiveLink)
            return;

        contentDiv.innerText = "";

        const message = (key: string): string => this.chargy.GetLocalizedMessage(key);

        let   statusText:  string;
        let   buttonLabel: string | null = null;

        switch (state.kind)
        {

            case "installation":
                statusText  = message("liveReloadActive") + " (" + message("allowedByThisInstallation") + ")";
                break;

            case "session":
                statusText  = message("liveReloadActive") + " – " + message("thisSessionOnly");
                buttonLabel = message("changeLabel");
                break;

            case "always":
                statusText  = message("liveReloadActive") +
                              (state.since != null && state.since !== ""
                                   ? " – " + message("trustedSince") + " " + new Date(state.since).toLocaleDateString(this.UILanguage)
                                   : "");
                buttonLabel = message("changeLabel");
                break;

            case "denied":
                statusText  = message("liveReloadBlocked");
                buttonLabel = message("changeLabel");
                break;

            case "ask":
                statusText  = message("liveReloadNotActive");
                buttonLabel = message("allowLabel");
                break;

            case "unavailable":
                statusText  = message("liveReloadNotPossible");
                break;

        }

        createDiv(contentDiv, "status", statusText);

        if (buttonLabel !== null)
        {

            const changeButton      = contentDiv.appendChild(document.createElement('button'));
            changeButton.className  = "linkButton trustChange";
            changeButton.innerText  = buttonLabel;

            // Reopens the dialog with every origin's current choice
            // pre-selected, so changing one answer keeps the others and simply
            // dismissing the dialog leaves every decision as it was. The button
            // is only a way back into the question, never itself a change.
            changeButton.onclick    = (): void => {
                this.startLiveLinkRefresh(LiveLink, true);
            };

        }

        rowDiv.style.display = "";

    }

    //#endregion

    //#region The remembered origins on the settings screen

    private loadPrivacySettings(): PrivacySettings
    {
        try {
            return parsePrivacySettings(localStorage.getItem(PRIVACY_SETTINGS_STORAGE_KEY));
        }
        catch {
            return parsePrivacySettings(null);
        }
    }

    private savePrivacySettings(settings: PrivacySettings): void
    {
        try {
            localStorage.setItem(PRIVACY_SETTINGS_STORAGE_KEY, serializePrivacySettings(settings));
        }
        catch {
            // Storage unavailable or full; in-memory setting still applies for this session.
        }
    }

    private refreshPrivacySettingsUI(): void
    {
        this.privacyCheckForUpdatesInput.checked = this.privacySettings.checkForUpdatesOnStart;
        this.privacyLoadMapTilesInput.checked    = this.privacySettings.loadExternalMapTiles;
    }

    private applyMapTileLayerSetting(enabled: boolean): void
    {
        if (enabled)
        {
            if (this.mapboxTileLayer === null)
            {
                this.mapboxTileLayer = L.tileLayer('https://api.mapbox.com/styles/v1/{id}/tiles/{z}/{x}/{y}?access_token={accessToken}', {
                    attribution:  '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a> <strong><a href="https://www.mapbox.com/map-feedback/" target="_blank">Improve this map</a></strong>',
                    tileSize:      512,
                    maxZoom:        18,
                    zoomOffset:     -1,
                    id:           'mapbox/light-v10',
                    accessToken:  this.appContext.mapbox.accessToken
                } as L.TileLayerOptions & { accessToken: string });
                this.mapboxTileLayer.addTo(this.map);
            }
        }
        else if (this.mapboxTileLayer !== null)
        {
            this.map.removeLayer(this.mapboxTileLayer);
            this.mapboxTileLayer = null;
        }
    }

    private showSettingsMenu(): void
    {
        this.trustManagement.hide();
        this.settingsScreenDiv.scrollTop = 0;
        this.settingsMenuDiv.style.display           = "block";
        this.settingsTrustedOriginsDiv.style.display = "none";
        this.settingsPrivacyDiv.style.display        = "none";
    }

    private refreshTrustedOriginsList(): void
    {

        const store = this.loadTrustedOrigins();

        //#region The retention controls

        this.trustRetentionEnabledInput.checked = store.retentionMonths !== null;
        this.trustRetentionMonthsInput.disabled = store.retentionMonths === null;

        if (store.retentionMonths !== null)
            this.trustRetentionMonthsInput.value = store.retentionMonths.toString();

        //#endregion

        // Sorted by operator, then by age; entries without a label at the end.
        const entries = [ ...store.origins ].sort(
                            (entry1, entry2) => (entry1.label === "" ? 1 : 0) - (entry2.label === "" ? 1 : 0) ||
                                                entry1.label.localeCompare(entry2.label)                      ||
                                                entry1.since.localeCompare(entry2.since));

        this.trustedOriginsListDiv.innerText     = "";
        this.noTrustedOriginsDiv.style.display   = entries.length > 0 ? "none" : "block";

        for (const entry of entries)
        {

            const rowDiv          = createDiv(this.trustedOriginsListDiv, "trustedOrigin");

            const infosDiv        = createDiv(rowDiv, "infos");

            // The origin itself is stored hashed, so the row is named after the
            // operator whose document the user consented to. That label is text
            // from an outside document: assigned as text, never as markup.
            createDiv(infosDiv,
                      "origin",
                      entry.label !== ""
                          ? entry.label
                          : this.chargy.GetLocalizedMessage("unknownOperatorLabel"));

            const detailsDiv      = createDiv(infosDiv, "details");

            const decisionDiv     = createDiv(detailsDiv, "decision");
            if (entry.decision === "allow")
                setIconAndText(decisionDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("allowedLabel"));
            else
                setIconAndText(decisionDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("blockedLabel"));

            if (entry.since !== "")
                createDiv(detailsDiv, "since",
                          this.chargy.GetLocalizedMessage("sinceLabel") + " " +
                          new Date(entry.since).toLocaleDateString(this.UILanguage));

            const expiry = trustedOriginExpiry(entry, store.retentionMonths);

            if (expiry !== null)
                createDiv(detailsDiv, "expires",
                          this.chargy.GetLocalizedMessage("expiresLabel") + " " +
                          expiry.toLocaleDateString(this.UILanguage));

            const deleteButton      = rowDiv.appendChild(document.createElement('button'));
            deleteButton.type       = "button";
            deleteButton.className  = "delete";
            setIcon(deleteButton, "fas fa-trash-alt");
            deleteButton.title      = this.chargy.GetLocalizedMessage("deleteLabel");
            deleteButton.setAttribute("aria-label", deleteButton.title);
            deleteButton.onclick    = (): void => {

                // Salt and hash identify the entry; a plain origin to delete by
                // does not exist here, which is the point of the hashing. For
                // the same reason a session grant given under this origin
                // cannot be cleared from the settings - it ends with the
                // session either way.
                const stored   = this.loadTrustedOrigins();
                stored.origins = stored.origins.filter(candidate => candidate.hash !== entry.hash ||
                                                                    candidate.salt !== entry.salt);
                this.saveTrustedOrigins(stored);

                this.refreshTrustedOriginsList();

                // Revoking a decision has to reach an already-running poll: a
                // live link loaded before this deletion keeps polling with the
                // targets it captured then, including the origin just removed.
                // Stopping is enough - the settings screen has replaced the live
                // link view, so there is nothing to re-poll until a document is
                // shown again, which prepares afresh. Restarting here instead
                // would pop the trust dialog over the settings screen for the
                // very origin the user is removing.
                this.stopLiveLinkRefresh();

            };

        }

    }

    //#endregion

    private stopLiveLinkRefresh(): void
    {

        // Invalidate UI updates and cancel the transfer when the document or
        // trust decision changes. An older completion never re-arms a timer.
        this.liveLinkRefreshGeneration++;
        this.liveLinkRequestController?.abort();
        this.liveLinkRequestController = null;
        this.liveLinkRetry = null;
        this.liveLinkPolling = false;
        this.liveLinkNextAttemptAt = null;

        if (this.liveLinkRefreshTimer !== null)
        {
            clearTimeout(this.liveLinkRefreshTimer);
            this.liveLinkRefreshTimer = null;
        }

    }

    // The well-formed transports of a live link. liveTransports comes from a
    // document written elsewhere, so it may hold entries that are not
    // transports at all; every reader goes through here, so a broken transport
    // is simply dropped and the rest still work instead of the whole live link
    // failing over it.
    private liveLinkTransports(LiveLink: chargeTransparencyLiveLink.IChargeTransparencyLiveLink): Array<chargeTransparencyLiveLink.LiveTransports>
    {

        return Array.isArray(LiveLink.liveTransports)
                   ? LiveLink.liveTransports.filter(
                         (transport): transport is chargeTransparencyLiveLink.LiveTransports =>
                             chargeTransparencyLiveLink.isLiveTransport(transport)
                     )
                   : [];

    }

    // The URLs of a transport, in the order of their priority. A transport
    // states its endpoints in "urls" - a plain string, or one with a priority
    // and a weight - and nowhere else: a transport written against the
    // withdrawn singular "url" names no endpoint at all, so there is nothing
    // here to show and nothing to poll.
    private liveLinkTransportURLs(transport: chargeTransparencyLiveLink.LiveTransports): Array<string>
    {

        const urls        = new Array<string>();

        const sortedURLs  = [ ...(transport.urls ?? []) ].sort(
                                (url1, url2) => (typeof url1 === "string" ? 0 : url1.priority ?? 0) -
                                                (typeof url2 === "string" ? 0 : url2.priority ?? 0)
                            );

        for (const sortedURL of sortedURLs)
        {

            const url = typeof sortedURL === "string" ? sortedURL : sortedURL.url;

            if (url !== "")
                urls.push(url);

        }

        return urls;

    }

    // Asks each URL in turn until one answers with a live link. A document that
    // describes a different session is ignored, and so is one that is not newer
    // than what is on screen.
    private async reloadLiveLink(LiveLink:       chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                 targets:        Array<LiveLinkPollTarget>,
                                 customHeaders:  Array<ICustomHeader>,
                                 generation:     number,
                                 signal:         AbortSignal): Promise<LiveLinkPollResult>
    {

        const failures: LiveLinkPollFailure[] = [];
        for (const target of targets)
        {

            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                break;

            const requestURL = this.liveLinkRefreshURL(target.url, LiveLink);

            // Adding the timestamp must not move the URL out of the prefix or
            // origin it was allowed under.
            if (target.prefix !== undefined && !isWithinURLPrefixAfterQueryAppend(requestURL.href, target.prefix))
                continue;

            if (requestURL.origin !== target.url.origin)
                continue;

            const response = await requestLiveLink(requestURL, resolveRequestHeaders(customHeaders), target.maxPayloadBytes, signal, this.electron, target.prefix);
            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                break;

            if (response.kind !== "received")
            {
                failures.push(response);
                continue;
            }

            this.liveLinkLastSuccessfulFetch = response.receivedAt;
            const reloaded = response.document;
            if (!chargeTransparencyLiveLink.IsAChargeTransparencyLiveLink(reloaded) ||
                reloaded["@id"] !== LiveLink["@id"])
            {
                failures.push({ kind: "document", origin: response.origin });
                continue;
            }

            if (!this.isNewerLiveLink(reloaded, LiveLink)){
                const state=this.livePOIStates.get(LiveLink);
                if(state!==undefined){
                    try{
                        const incoming=readLiveSessionDocument(response.text),current=readLiveSessionDocument(state.originals.at(-1)??'');
                        if(incoming.reference!==current.reference){
                            await observeRejectedLiveCandidate(new POITrustService(this.trustStore,bundledTrustedPublicKeys),state,response.text,signal);
                            failures.push({kind:'conversion',origin:response.origin,detail:this.chargy.GetLocalizedMessage('poiLiveRejected')});continue;
                        }
                    }catch{failures.push({kind:'conversion',origin:response.origin,detail:this.chargy.GetLocalizedMessage('poiLiveRejected')});continue;}
                }
                return { kind: "unchanged", origin: response.origin };
            }

            let detail: string | undefined;
            const previousResult = this.liveLinkPollResult;
            const previousUpdate = this.liveLinkLastAppliedUpdate;
            // The render starts a new generation. Carry these values through
            // it instead of allowing this older poll to update the new view.
            this.liveLinkPollResult = { kind: "updated", origin: response.origin };
            this.liveLinkLastAppliedUpdate = response.receivedAt;
            try
            {
                const accepted = await this.detectAndConvertContentFormat(response.text, {
                    prepareUI: false,
                    liveReload: true,
                    signal,
                    isCurrent: () => this.isLiveLinkRefreshCurrent(LiveLink, generation),
                    onError: error => { detail = this.getSessionCryptoResultText(error); }
                });
                if (accepted)
                    return { kind: "updated", origin: response.origin };
            }
            catch
            {
                // Conversion failures are distinct from successful transfers.
            }
            if (!this.isLiveLinkRefreshCurrent(LiveLink, generation))
                break;
            this.liveLinkPollResult = previousResult;
            this.liveLinkLastAppliedUpdate = previousUpdate;
            failures.push({ kind: "conversion", origin: response.origin, ...(detail !== undefined ? { detail } : {}) });
        }

        return { kind: "failed", failures };
    }

    // The request says which version the client already has, as
    // "lastUpdated=<timestamp>" next to whatever the URL already carries. A
    // server that keeps track of that can answer with less than the whole
    // document; one that does not care ignores the parameter.
    private liveLinkRefreshURL(url:       URL,
                               LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink): URL
    {

        const refreshURL  = new URL(url.href);
        const lastUpdated = chargyLib.asString(LiveLink["lastUpdated"]);

        if (lastUpdated !== undefined && lastUpdated !== "")
            refreshURL.searchParams.set("lastUpdated", lastUpdated);

        return refreshURL;

    }

    // "lastUpdated" is what a document says about its own recency, and it is
    // what decides here. A document that does not carry it cannot be told apart
    // from the one already loaded, so it is left alone.
    private isNewerLiveLink(reloaded:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                            current:   chargeTransparencyLiveLink.IChargeTransparencyLiveLink): boolean
    {

        const reloadedLastUpdated = chargyLib.asString(reloaded["lastUpdated"]);

        if (reloadedLastUpdated === undefined)
            return false;

        const currentLastUpdated  = chargyLib.asString(current["lastUpdated"]);

        if (currentLastUpdated === undefined)
            return true;

        return chargyLib.parseUTC(reloadedLastUpdated).valueOf() >
               chargyLib.parseUTC(currentLastUpdated). valueOf();

    }

    //#endregion

    private appendLiveLinkInfoRow(tableDiv:   HTMLDivElement,
                                  className:  string,
                                  iconClass:  string,
                                  content:    string|HTMLElement): HTMLDivElement
    {

        const rowDiv         = tableDiv.appendChild(document.createElement('div'));
        rowDiv.className     = className;

        const iconDiv        = rowDiv.appendChild(document.createElement('div'));
        iconDiv.className    = "icon";
        setIcon(iconDiv, iconClass);

        const textDiv        = rowDiv.appendChild(document.createElement('div'));
        textDiv.className    = "text";

        if (typeof content === "string")
            textDiv.innerText = content;
        else
            textDiv.appendChild(content);

        return rowDiv;

    }

    // How many signatures a document carries, as a sentence rather than a number.
    private liveLinkSignatureCountText(count: number): string
    {

        return count === 1
                   ? this.chargy.GetLocalizedMessage("documentOneSignatureLabel")
                   : this.chargy.GetLocalizedMessageWithParameter("documentSignaturesLabel", count);

    }

    // The signatures over the whole document and what became of them.
    //
    // Says only what was actually established. A document nobody signed is not
    // the same as one whose signature does not match, and neither is the same as
    // a signature this application cannot judge because it does not know the
    // algorithm - so each gets its own wording, and the detail lines come from
    // ChargyCore, which knows which of the three it found.
    /**
     * The one line that says what the signatures over the document came to.
     *
     * The window shows it in the signature row and the command line prints it
     * beside the verdict, so it lives here once: one document, one wording, in
     * one language - the user's. Null means there is nothing to say at all.
     *
     * Naming the ratio is the only honest headline when some verified and some
     * did not, because neither "verified" nor "not verified" is then true of
     * the document as a whole.
     */
    private liveLinkSignatureHeadline(LiveLink: chargeTransparencyLiveLink.IChargeTransparencyLiveLink): string | null
    {

        const verification   = LiveLink.signatureVerification;
        const signatureCount = Array.isArray(LiveLink.signatures) ? LiveLink.signatures.length : 0;

        // A document read by a ChargyCore that does not verify document
        // signatures carries no verdict. Counting the signatures is then still
        // honest; claiming anything about them would not be.
        if (verification === undefined)
            return signatureCount > 0 ? this.liveLinkSignatureCountText(signatureCount) : null;

        const countAnd = (message: string): string =>
                             this.liveLinkSignatureCountText(signatureCount) + " · " + message;

        return verification.status === "unsigned"
                   ? this.chargy.GetLocalizedMessage("documentNotSignedLabel")
                   : verification.status === "allValid"
                         ? countAnd(this.chargy.GetLocalizedMessage("documentSignaturesVerifiedLabel"))
                         : verification.status === "someValid"
                               ? countAnd(this.chargy.GetLocalizedMessageWithParameter(
                                              "documentSignaturesPartiallyVerifiedLabel",
                                              verification.validCount.toString() + "/" + signatureCount.toString()
                                          ))
                               : countAnd(this.chargy.GetLocalizedMessage("documentSignaturesNotVerifiedLabel"));

    }

    private appendLiveLinkSignatureRow(tableDiv:  HTMLDivElement,
                                       LiveLink:  chargeTransparencyLiveLink.IChargeTransparencyLiveLink): void
    {

        const verification   = LiveLink.signatureVerification;
        const headline       = this.liveLinkSignatureHeadline(LiveLink);

        // Nothing was established and there is nothing to count: no row rather
        // than an empty one.
        if (headline === null)
            return;

        // Counted, but not judged - so there is a line to show and no verdict
        // to colour it with.
        if (verification === undefined)
        {

            this.appendLiveLinkInfoRow(
                tableDiv,
                "signatureInfos",
                "fas fa-file-signature",
                headline
            );

            return;

        }

        const contentDiv     = document.createElement('div');
        const statusDiv      = createDiv(contentDiv, "signatureStatus");

        const describe       = (state:      string,
                                iconClass:  string,
                                text:       string): void => {

            statusDiv.classList.add(state);

            const iconElement     = statusDiv.appendChild(document.createElement('i'));
            iconElement.className = iconClass;

            // As a text node, not as markup: none of this is meant to be read
            // as HTML, and part of it comes from a document written elsewhere.
            statusDiv.appendChild(document.createTextNode(" " + text));

        };

        // The colour says how bad it is, the wording says what happened.
        const state    = documentSignatureState(verification);

        describe(state,
                 state === "valid"   ? "fas fa-check-circle"
                 : state === "invalid" ? "fas fa-times-circle"
                 :                       "fas fa-exclamation-circle",
                 headline);

        // Why, in ChargyCore's words: that the signature does not match, that
        // the key is not in the document, that the algorithm is unknown.
        //
        // Several signatures failing the same way say one thing, not several,
        // so the same sentence is never printed twice - whatever the core that
        // produced the warnings did about it.
        const shown = new Set<string>();

        for (const warning of LiveLink.warnings ?? [])
        {

            const text = this.chargy.GetLocalizedText(warning.message);

            if (text != null && text !== "" && !shown.has(text))
            {

                shown.add(text);

                createDiv(contentDiv, "signatureWarning", text);

            }

        }

        this.appendLiveLinkInfoRow(
            tableDiv,
            "signatureInfos",
            "fas fa-file-signature",
            contentDiv
        );

    }

    // The one verdict over the whole live link, the counterpart of the badge a
    // charge transparency record carries: everything verified, something that
    // could not be judged, or something that demonstrably does not hold.
    //
    // Two independent things have to hold for green, and both are signatures:
    // the ones over the document - which make the transport URLs and the listed
    // keys the operator's - and the ones over every single meter value. The
    // worst of the two decides, because a verdict over the whole is only ever
    // as good as its weakest part.
    private liveLinkOverallState(LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                 MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null): LiveLinkOverallState
    {

        const states       = new Array<LiveLinkOverallState>();
        const verification = LiveLink.signatureVerification;

        //#region What the signatures over the document say

        if (verification !== undefined)
            states.push(documentSignatureState(verification));

        //#endregion

        //#region What the signatures over the meter values say

        const chargingSession = MeterValues?.chargingSessions?.[0];

        if (chargingSession != null)
        {

            const sessionState = meterValueSessionState(chargingSession.verificationResult?.status);

            if (sessionState === "valid")
                states.push(this.hasSessionWarnings(chargingSession) ? "warning" : "valid");

            else if (sessionState !== null)
                states.push(sessionState);

            // The session verdict is an aggregate; the badge claims something
            // about every single meter value, so every single one is looked at.
            for (const measurement of chargingSession.measurements ?? [])
                for (const measurementValue of measurement.values)
                    states.push(measurementValueState(measurementValue.result?.status));

        }

        //#endregion

        // Nothing to go on at all - no verification of the document, and no
        // meter values yet.
        return worstLiveLinkState(states);

    }

    // The badge in the top right corner of the live link, built exactly like
    // the one of a charge transparency record so that it reads the same.
    private appendLiveLinkVerificationStatus(liveLinkDiv:  HTMLDivElement,
                                             LiveLink:     chargeTransparencyLiveLink.IChargeTransparencyLiveLink,
                                             MeterValues:  chargeTransparencyRecord.IChargeTransparencyRecord|null): void
    {

        const statusDiv     = liveLinkDiv.appendChild(document.createElement('div'));
        statusDiv.className = "verificationStatus";

        const describe      = (iconClass: string, messageKey: string): void => {

            const iconElement     = statusDiv.appendChild(document.createElement('i'));
            iconElement.className = iconClass;

            statusDiv.appendChild(document.createTextNode(" " + this.chargy.GetLocalizedMessage(messageKey)));

        };

        switch (this.liveLinkOverallState(LiveLink, MeterValues))
        {

            case "valid":
                describe("fas fa-check-circle",       "liveLinkValidLabel");
                break;

            case "warning":
                statusDiv.classList.add("warning");
                describe("fas fa-exclamation-circle", "liveLinkWarningsLabel");
                break;

            case "invalid":
                describe("fas fa-times-circle",       "liveLinkInvalidLabel");
                break;

            case "unvalidated":
                describe("fas fa-question-circle",    "Unvalidated");
                break;

        }

    }

    private createLiveLinkTransportDiv(transport: chargeTransparencyLiveLink.LiveTransports): HTMLDivElement {

        const transportDiv = document.createElement('div');
        transportDiv.className = "liveLinkTransport";

        const transportTypeDiv = transportDiv.appendChild(document.createElement('div'));
        transportTypeDiv.className = "type";
        transportTypeDiv.innerText = transport.type;

        if (transport.urls)
        {
            for (const urlInfo of transport.urls)
            {
                const url       = typeof urlInfo === "string" ? urlInfo : urlInfo.url;
                const labelInfo = typeof urlInfo === "string"
                                      ? ""
                                      : [
                                            urlInfo.priority != null ? "Priorität " + urlInfo.priority.toString() : "",
                                            urlInfo.weight   != null ? "Gewicht "   + urlInfo.weight.  toString() : ""
                                        ].filter(value => value !== "").join(", ");

                transportDiv.appendChild(this.createLiveLinkAnchor(url, labelInfo !== "" ? url + " (" + labelInfo + ")" : url));
            }
        }

        if (transport.totp)
        {
            const totpDiv = transportDiv.appendChild(document.createElement('div'));
            totpDiv.className = "totp";
            totpDiv.innerText = transport.totp.timeStep != null
                                    ? "TOTP: " + transport.totp.timeStep.toString() + " s"
                                    : "TOTP";
        }

        return transportDiv;

    }

    private createLiveLinkAnchor(url: string,
                                 text: string): HTMLAnchorElement {

        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener";
        anchor.innerText = text;

        return anchor;

    }

    //#endregion

    //#region showChargeTransparencyRecord  (CTR)

    private showChargeTransparencyRecord(CTR: chargeTransparencyRecord.IChargeTransparencyRecord) : void
    {

        if (this.currentChargeTransparencyRecord !== CTR)
            this.measurementValuesViewMode           = "measurements";

        this.currentChargeTransparencyRecord         = CTR;
        this.currentChargeTransparencyLiveLink       = null;
        this.currentLiveLinkMeterValues              = null;
        this.currentPublicKeyLookup                  = null;
        this.currentSimpleURL                        = null;
        this.currentGlobalError                      = null;
        this.clearRenderedChargeData();

        //#region Prepare View

        this.inputDiv.style.flexDirection            = "column";
        this.aboutScreenDiv.style.display            = "none";
        //this.imprintScreenDiv.style.display          = "none";
        this.chargingSessionScreenDiv.style.display  = "flex";
        this.chargingSessionScreenDiv.innerText      = "";
        this.invalidDataSetsScreenDiv.style.display  = "none";
        this.invalidDataSetsScreenDiv.innerText      = "";
        this.hideVerificationReport();
        this.inputButtonsDiv.style.display           = "flex";
        this.exportButtonDiv.style.display           = "flex";
        this.verificationReportButton.hidden         = this.capturedReportInputs === null;

        //#endregion


        //#region Show CTR infos

        const descriptionDiv      = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
        descriptionDiv.id         = "description";
        descriptionDiv.innerText  = this.chargy.GetLocalizedText(CTR.description) ?? this.chargy.GetLocalizedMessage("All charging sessions");

        const ctrBeginText        = CTR.begin != null ? chargyLib.formatLocalDate(CTR.begin, this.UILanguage) : null;
        const ctrEndText          = CTR.end   != null ? chargyLib.formatLocalDate(CTR.end,   this.UILanguage) : null;

        if (typeof(ctrBeginText) === "string") {
            const beginDiv = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            beginDiv.id          = "begin";
            beginDiv.className   = "dates";
            beginDiv.textContent = (ctrBeginText == ctrEndText ? this.chargy.GetLocalizedMessage("on") : this.chargy.GetLocalizedMessage("from")) + " " + ctrBeginText;
        }

        if (typeof(ctrEndText) === "string" && ctrEndText != ctrBeginText) {
            const endDiv = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            endDiv.id            = "end";
            endDiv.className     = "dates";
            endDiv.textContent   = this.chargy.GetLocalizedMessage("till") + " " + ctrEndText;
        }

        //#endregion

        //#region Show global contract infos

        // if (CTR.contracts)
        // {
        // }

        //#endregion

        //#region Show all charging sessions...

        if (CTR.chargingSessions)
        {

            const chargingSessionsDiv  = this.chargingSessionScreenDiv.appendChild(document.createElement('div'));
            chargingSessionsDiv.id   = "chargingSessions";

            for (const chargingSession of CTR.chargingSessions)
            {

                const chargingSessionDiv    = createDiv(chargingSessionsDiv, "chargingSession");
                chargingSession.ctr         = CTR;
                this.sessionElements.set(chargingSession, chargingSessionDiv);
                const selectChargingSession = (): void => {

                    const AllChargingSessionsDivs = document.getElementsByClassName("chargingSession");

                    for (const singleChargingSessionDiv of AllChargingSessionsDivs)
                        singleChargingSessionDiv.classList.remove("activated");

                    chargingSessionDiv.classList.add("activated");
                    this.showChargingSessionDetails(chargingSession);

                };
                chargingSessionDiv.onclick = selectChargingSession;
                makeKeyboardActivatable(chargingSessionDiv, selectChargingSession);

                //#region Show session time infos

                try
                {

                    if (typeof(chargingSession.begin) === "string")
                    {

                        const dateDiv  = chargingSessionDiv.appendChild(document.createElement('div'));
                        dateDiv.className = "date";
                        let dateText = chargyLib.time2human(chargingSession.begin);

                        if (typeof(chargingSession.end) === "string")
                        {

                            const endUTC     = chargyLib.parseUTC(chargingSession.end);
                            const durationMs = endUTC.valueOf() - chargyLib.parseUTC(chargingSession.begin).valueOf();

                            dateText += " - " +
                                        (Math.floor(durationMs / 86_400_000) > 0 ? chargyLib.formatLocalWeekday(endUTC, this.UILanguage) + " " : "") +
                                        chargyLib.formatLocalTimeHMS(endUTC) +
                                        this.chargy.GetLocalizedMessage("timeSuffix");

                        }

                        dateDiv.textContent = dateText;

                    }

                }
                catch (exception)
                { 
                    console.log("Could not show session time infos of charging session '" + chargingSession["@id"] + "':" , exception);
                }

                //#endregion

                const tableDiv              = chargingSessionDiv.appendChild(document.createElement('div'));
                      tableDiv.className    = "table";

                //#region Show energy infos

                try
                {

                    const productInfoDiv                   = tableDiv.appendChild(document.createElement('div'));
                    productInfoDiv.className             = "productInfos";

                    const productIconDiv                   = productInfoDiv.appendChild(document.createElement('div'));
                    productIconDiv.className             = "icon";
                    setIcon(productIconDiv, "fas fa-chart-pie");

                    const productDiv                       = productInfoDiv.appendChild(document.createElement('div'));
                    productDiv.className                 = "text";
                    if (chargingSession.product != null)
                        productDiv.append(document.createTextNode(chargingSession.product["@id"]), document.createElement('br'));

                    if (chargingSession.begin !== undefined && chargingSession.end !== undefined)
                    {

                        const durationMs   = chargyLib.parseUTC(chargingSession.end).valueOf() - chargyLib.parseUTC(chargingSession.begin).valueOf();
                        const durationText = this.chargy.GetLocalizedMessage("chargingDurationLabel") + " " + this.formatChargingDuration(durationMs);
                        productDiv.append(document.createTextNode(durationText));

                        if (chargingSession.chargingProductRelevance?.time != undefined)
                        {
                            switch (chargingSession.chargingProductRelevance.time)
                            {

                                case "Unknown":
                                case "Ignored":
                                case "Important":
                                    break;

                                case "Informative":
                                    appendRelevanceSpan(productDiv, this.chargy.GetLocalizedMessage("informativeLabel"));
                                    break;

                                default:
                                    appendRelevanceSpan(productDiv, chargingSession.chargingProductRelevance.time);
                                    break;

                            }
                        }

                    }

                    for (const measurement of chargingSession.measurements ?? [])
                    {
                        if (measurement.values.length > 0)
                        {

                            if (measurement.phenomena && measurement.phenomena.length > 0)
                            {

                                const phenomenon         = measurement.phenomena[0] as MeasurementPhenomenon;

                                measurement.name         = phenomenon.name        ?? measurement.name;
                                measurement.obis         = phenomenon.obis        ?? measurement.obis;
                                measurement.unit         = phenomenon.unit        ?? measurement.unit;
                                measurement.unitEncoded  = phenomenon.unitEncoded ?? measurement.unitEncoded;
                                measurement.valueType    = phenomenon.valueType   ?? measurement.valueType;
                                measurement.scale        = phenomenon.scale       ?? measurement.scale;

                            }

                            const first  = measurement.values[0]?.value                           ?? new Decimal(0);
                            const last   = measurement.values[measurement.values.length-1]?.value ?? first;
                            let   amount = parseFloat(((last.minus(first)).times(Math.pow(10, measurement.scale))).toFixed(10));

                            switch (measurement.unit)
                            {

                                case "kWh":
                                case "KILO_WATT_HOURS":
                                    break;

                                // "WATT_HOURS" or "Wh"
                                default:
                                    amount = parseFloat((amount / 1000).toFixed(10));
                                    break;

                            }

                            productDiv.append(
                                document.createElement('br'),
                                document.createTextNode(chargyLib.measurementName2human(measurement.name) + " " + amount.toString() + " kWh")
                            );

                            if (chargingSession.chargingProductRelevance?.energy != undefined)
                            {
                                switch (chargingSession.chargingProductRelevance.energy)
                                {

                                    case "Unknown":
                                    case "Ignored":
                                    case "Important":
                                        break;

                                    case "Informative":
                                        appendRelevanceSpan(productDiv, this.chargy.GetLocalizedMessage("informativeLabel"));
                                        break;

                                    default:
                                        appendRelevanceSpan(productDiv, chargingSession.chargingProductRelevance.energy);
                                        break;

                                }
                            }

                        }

                    }

                }
                catch (exception)
                { 
                    console.log("Could not show energy infos of charging session '" + chargingSession["@id"] + "':" , exception);
                }

                //#endregion

                //#region Show parking infos

                try
                {

                    if (chargingSession.parking && chargingSession.parking.length > 0)
                    {

                        const parkingInfoDiv                   = tableDiv.appendChild(document.createElement('div'));
                        parkingInfoDiv.className             = "parkingInfos";

                        const parkingIconDiv                   = parkingInfoDiv.appendChild(document.createElement('div'));
                        parkingIconDiv.className             = "icon";
                        setIcon(parkingIconDiv, "fas fa-parking");

                        const parkingDiv                       = parkingInfoDiv.appendChild(document.createElement('div'));
                        parkingDiv.className                 = "text";

                        const lastParking = chargingSession.parking[chargingSession.parking.length-1];

                        if (lastParking?.end != null)
                        {

                            const parkingBegin = chargyLib.parseUTC(chargingSession.parking[0]?.begin ?? "-");
                            const parkingEnd   = chargyLib.parseUTC(lastParking.end);
                            const parkingMs    = parkingEnd.valueOf() - parkingBegin.valueOf();
                            const parkingText  = this.chargy.GetLocalizedMessage("parkingDurationLabel") + " " +
                                                 formatLocalizedDuration(parkingMs, key => this.chargy.GetLocalizedMessage(key), true);
                            parkingDiv.append(document.createTextNode(parkingText));

                            if (chargingSession.chargingProductRelevance?.parking != undefined)
                            {
                                switch (chargingSession.chargingProductRelevance.parking)
                                {

                                    case "Unknown":
                                    case "Ignored":
                                    case "Important":
                                        break;

                                    case "Informative":
                                        appendRelevanceSpan(parkingDiv, this.chargy.GetLocalizedMessage("informativeLabel"));
                                        break;

                                    default:
                                        appendRelevanceSpan(parkingDiv, chargingSession.chargingProductRelevance.parking);
                                        break;

                                }
                            }

                        }

                    }

                }
                catch (exception)
                { 
                    console.log("Could not show parking infos of charging session '" + chargingSession["@id"] + "':" , exception);
                }

                //#endregion

                //#region Show authorization start/stop information

                try
                {

                    if (chargingSession.authorizationStart != null)
                    {

                        const authorizationStartDiv            = tableDiv.appendChild(document.createElement('div'));
                            authorizationStartDiv.className  = "authorizationStart";

                        const authorizationStartIconDiv                   = authorizationStartDiv.appendChild(document.createElement('div'));
                        authorizationStartIconDiv.className             = "icon";
                        switch (chargingSession.authorizationStart.type)
                        {

                            case "cryptoKey":
                                setIcon(authorizationStartIconDiv, "fas fa-key");
                                break;

                            case "eMAId":
                            case "EVCOId":
                                setIcon(authorizationStartIconDiv, "fas fa-mobile-alt");
                                break;

                            default:
                                setIcon(authorizationStartIconDiv, "fas fa-id-card");
                                break;

                        }

                        const authorizationStartIdDiv                     = authorizationStartDiv.appendChild(document.createElement('div'));
                        authorizationStartIdDiv.className               = "id";
                        authorizationStartIdDiv.textContent             = chargingSession.authorizationStart["@id"];

                    }

                    if (chargingSession.authorizationStop != null)
                    {

                        const authorizationStopDiv            = tableDiv.appendChild(document.createElement('div'));
                            authorizationStopDiv.className  = "authorizationStop";

                        const authorizationStopIconDiv                   = authorizationStopDiv.appendChild(document.createElement('div'));
                        authorizationStopIconDiv.className             = "icon";
                        switch (chargingSession.authorizationStop.type)
                        {

                            case "cryptoKey":
                                setIcon(authorizationStopIconDiv, "fas fa-key");
                                break;

                            case "eMAId":
                            case "EVCOId":
                                setIcon(authorizationStopIconDiv, "fas fa-mobile-alt");
                                break;

                            default:
                                setIcon(authorizationStopIconDiv, "fas fa-id-card");
                                break;

                        }

                        const authorizationStopIdDiv                     = authorizationStopDiv.appendChild(document.createElement('div'));
                        authorizationStopIdDiv.className               = "id";
                        authorizationStopIdDiv.textContent             = chargingSession.authorizationStop["@id"];

                    }                        

                } catch (exception)
                {
                    console.log("Could not show authorization start/stop infos of charging session '" + chargingSession["@id"] + "':" , exception);
                }

                //#endregion

                //#region Show charging station infos...

                try
                {

                    if ((chargingSession.EVSEId != null && chargingSession.EVSEId !== "")            || chargingSession.EVSE            ||
                        (chargingSession.chargingStationId != null && chargingSession.chargingStationId !== "") || chargingSession.chargingStation ||
                        (chargingSession.chargingPoolId != null && chargingSession.chargingPoolId !== "")    || chargingSession.chargingPool)

                         //chargingSession.EVSEId            != "DE*GEF*EVSE*CHARGY*1" &&
                         //chargingSession.chargingStationId != "DE*GEF*STATION*CHARGY*1")

                    {

                        const chargingStationInfoDiv            = tableDiv.appendChild(document.createElement('div'));
                        chargingStationInfoDiv.className      = "chargingStationInfos";

                        const chargingStationIconDiv            = chargingStationInfoDiv.appendChild(document.createElement('div'));
                        chargingStationIconDiv.className      = "icon";
                        setIcon(chargingStationIconDiv, "fas fa-charging-station");

                        const chargingStationDiv                = chargingStationInfoDiv.appendChild(document.createElement('div'));
                        chargingStationDiv.classList.add("text");

                        if ((chargingSession.EVSEId != null && chargingSession.EVSEId !== "") || chargingSession.EVSE) {

                            // if (chargingSession.EVSE == null || typeof chargingSession.EVSE !== 'object')
                            //     chargingSession.EVSE = this.chargy.GetEVSE(chargingSession.EVSEId);
                            if (!chargingSession.EVSE)
                            {
                                if (chargingSession.EVSEId !== undefined)
                                {
                                    const evse = this.chargy.GetEVSE(chargingSession.EVSEId);
                                    if (evse)
                                        chargingSession.EVSE = evse;
                                }
                            }

                            chargingStationDiv.classList.add("EVSE");
                            setTwoLineText(
                                chargingStationDiv,
                                chargingSession.EVSE?.description != null
                                    ? (this.chargy.GetLocalizedText(chargingSession.EVSE.description) ?? "")
                                    : null,
                                chargingSession.EVSEId ?? chargingSession.EVSE?.["@id"] ?? ""
                            );

                            if (chargingSession.EVSE)
                            {

                                chargingSession.chargingStation   = chargingSession.EVSE.chargingStation;
                                chargingSession.chargingStationId = chargingSession.EVSE.chargingStationId;

                                if (chargingSession.EVSE.chargingStation)
                                {
                                    chargingSession.chargingPool      = chargingSession.EVSE.chargingStation.chargingPool;
                                    chargingSession.chargingPoolId    = chargingSession.EVSE.chargingStation.chargingPoolId;
                                    //address           = chargingSession.EVSE.chargingStation.address;
                                }

                            }

                        }

                        else if ((chargingSession.chargingStationId != null && chargingSession.chargingStationId !== "") || chargingSession.chargingStation) {

                            // if (chargingSession.chargingStation == null || chargingSession.chargingStation == undefined || typeof chargingSession.chargingStation !== 'object')
                            //     chargingSession.chargingStation = this.chargy.GetChargingStation(chargingSession.chargingStationId ?? "");
                            if (!chargingSession.chargingStation)
                            {
                                const station = this.chargy.GetChargingStation(chargingSession.chargingStationId ?? "");
                                if (station)
                                    chargingSession.chargingStation = station;
                            }

                            if (chargingSession.chargingStation)
                            {

                                chargingStationDiv.classList.add("chargingStation");
                                setTwoLineText(
                                    chargingStationDiv,
                                    chargingSession.chargingStation.description != null
                                        ? (this.chargy.GetLocalizedText(chargingSession.chargingStation.description) ?? "")
                                        : null,
                                    chargingSession.chargingStationId ?? chargingSession.chargingStation["@id"]
                                );

                                chargingSession.chargingPool      = chargingSession.chargingStation.chargingPool;
                                chargingSession.chargingPoolId    = chargingSession.chargingStation.chargingPoolId;

                            }
                            else
                                chargingStationDiv.remove();

                        }

                        else if ((chargingSession.chargingPoolId != null && chargingSession.chargingPoolId !== "") || chargingSession.chargingPool) {

                            // if (chargingSession.chargingPool == null || chargingSession.chargingPool == undefined || typeof chargingSession.chargingPool !== 'object')
                            //     chargingSession.chargingPool = this.chargy.GetChargingPool(chargingSession.chargingPoolId ?? "");
                            if (!chargingSession.chargingPool)
                            {
                                const pool = this.chargy.GetChargingPool(chargingSession.chargingPoolId ?? "");
                                if (pool)
                                    chargingSession.chargingPool = pool;
                            }

                            if (chargingSession.chargingPool)
                            {

                                chargingStationDiv.classList.add("chargingPool");
                                setTwoLineText(
                                    chargingStationDiv,
                                    chargingSession.chargingPool.description != null
                                        ? (this.chargy.GetLocalizedText(chargingSession.chargingPool.description) ?? "")
                                        : null,
                                    chargingSession.chargingPoolId ?? chargingSession.chargingPool["@id"]
                                );

                            }
                            else
                                chargingStationDiv.remove();

                        }

                    }

                } catch (exception)
                {
                    console.log("Could not show charging station infos of charging session '" + chargingSession["@id"] + "':" , exception);
                }

                //#endregion

                //#region Show location infos...

                try
                {

                    let address:chargyInterfaces.IAddress|undefined = undefined;

                    if (chargingSession.chargingStation?.address != null)
                        address = chargingSession.chargingStation.address;

                    else if (chargingSession.chargingPool?.address != null)
                        address = chargingSession.chargingPool.address;

                    if (address != null)
                    {

                        const locationInfoDiv        = tableDiv.appendChild(document.createElement('div'));
                        locationInfoDiv.className  = "locationInfos";

                        const locationIconDiv        = locationInfoDiv.appendChild(document.createElement('div'));
                        locationIconDiv.className  = "icon";
                        setIcon(locationIconDiv, "fas fa-map-marker-alt");

                        const locationDiv            = locationInfoDiv.appendChild(document.createElement('div'));
                        locationDiv.classList.add("text");
                        locationDiv.textContent    =   (address.street      != null ? " " + address.street        : "") +
                                                       (address.houseNumber != null ? " " + address.houseNumber   : "") +

                                                       (address.postalCode  != null || address.city != null ? "," : "") +
                                                       (address.postalCode  != null ? " " + address.postalCode    : "") +
                                                       (address.city        != null ? " " + address.city : "");

                    }

                } catch (exception)
                {
                    console.log("Could not show location infos of charging session '" + chargingSession["@id"] + "':" , exception);
                }

                //#endregion

                //#region Show total costs...

                try
                {

                    if (chargingSession.totalCosts != null)
                    {

                        const costsInfoDiv        = tableDiv.appendChild(document.createElement('div'));
                        costsInfoDiv.className  = "costsInfos";

                        const costsIconDiv        = costsInfoDiv.appendChild(document.createElement('div'));
                        costsIconDiv.className  = "icon";
                        setIcon(costsIconDiv, "fa-solid fa-euro-sign");

                        const textDiv             = costsInfoDiv.appendChild(document.createElement('div'));
                        textDiv.classList.add("text");

                        const costsDiv            = textDiv.appendChild(document.createElement('div'));
                        costsDiv.classList.add("costs");

                        if (chargingSession.totalCosts.total != 0)
                        {

                            const totalCostsDiv      = costsDiv.appendChild(document.createElement('div'));
                            totalCostsDiv.classList.add("totalCosts");

                            const totalCostsCost     = totalCostsDiv.appendChild(document.createElement('div'));
                            totalCostsCost.classList.add("totalCost");
                            totalCostsCost.textContent     = chargingSession.totalCosts.total.toString();

                            const totalCostsCurrency = totalCostsDiv.appendChild(document.createElement('div'));
                            totalCostsCurrency.classList.add("totalCostCurrency");
                            totalCostsCurrency.textContent = chargingSession.totalCosts.currency;

                        }

                    }

                } catch (exception)
                {
                    console.log("Could not show costs of charging session '" + chargingSession["@id"] + "':" , exception);
                }

                //#endregion


                //#region Add marker to map

                // First clear the map...
                while(this.markers.length > 0)
                {
                    const marker = this.markers.pop();
                    if (marker != null)
                        this.map.removeLayer(marker);
                }

                const leafletWithAwesomeMarkers = L as typeof L & {
                    AwesomeMarkers?: {
                        icon(options: Record<string, unknown>): L.Icon;
                    };
                };
                const redMarker     = leafletWithAwesomeMarkers.AwesomeMarkers?.icon({
                    prefix:               'fa',
                    icon:                 'exclamation',
                    markerColor:          'red',
                    iconColor:            '#ecc8c3'
                });

                const orangeMarker  = leafletWithAwesomeMarkers.AwesomeMarkers?.icon({
                    prefix:               'fa',
                    icon:                 this.isWarningSession(chargingSession) ? 'exclamation' : 'question',
                    markerColor:          'orange',
                    iconColor:            '#ae6a0a'
                });

                const greenMarker   = leafletWithAwesomeMarkers.AwesomeMarkers?.icon({
                    prefix:               'fa',
                    icon:                 'charging-station',
                    //markerColor:          'green',
                    //iconColor:            '#c2ec8e'
                    markerColor:          'cadetblue',
                    iconColor:            '#c1e9e0'
                });

                let markerIcon      = redMarker;

                if (chargingSession.verificationResult)
                {
                    switch (chargingSession.verificationResult.status) {

                        case chargyInterfaces.SessionVerificationResult.UnknownSessionFormat:
                        case chargyInterfaces.SessionVerificationResult.InplausibleMeasurement:
                            markerIcon = orangeMarker;
                            break;

                        case chargyInterfaces.SessionVerificationResult.PublicKeyNotFound:
                        case chargyInterfaces.SessionVerificationResult.InvalidPublicKey:
                        case chargyInterfaces.SessionVerificationResult.InvalidSignature:
                            markerIcon = redMarker;
                            break;

                        case chargyInterfaces.SessionVerificationResult.ValidSignature:
                            markerIcon = greenMarker;
                            break;

                        default:
                            break;

                    }
                }

             //   if (markerIcon == null)
             //       markerIcon = L.divIcon({className: 'my-div-icon', html: "here"});

                let geoLocation = null;

                if (chargingSession.chargingPool?.geoLocation != null)
                {
                    geoLocation = chargingSession.chargingPool.geoLocation;
                }

                if (chargingSession.chargingStation?.geoLocation != null)
                {
                    geoLocation = chargingSession.chargingStation.geoLocation;
                }

                if (geoLocation     != null &&
                    geoLocation.lat != 0    &&
                    geoLocation.lng != 0 )
                {

                    const marker = markerIcon == null
                                       ? L.marker([geoLocation.lat, geoLocation.lng]).addTo(this.map)
                                       : L.marker([geoLocation.lat, geoLocation.lng], { icon: markerIcon }).addTo(this.map);

                    if (markerIcon != null)
                        this.markers.push(marker);

                    if (this.minlat > geoLocation.lat)
                        this.minlat = geoLocation.lat;

                    if (this.maxlat < geoLocation.lat)
                        this.maxlat = geoLocation.lat;

                    if (this.minlng > geoLocation.lng)
                        this.minlng = geoLocation.lng;

                    if (this.maxlng < geoLocation.lng)
                        this.maxlng = geoLocation.lng;

                    if (chargingSession.verificationResult)
                    {
                        switch (chargingSession.verificationResult.status)
                        {

                            case chargyInterfaces.SessionVerificationResult.Unvalidated:
                                marker.bindPopup(this.chargy.GetLocalizedMessage("Unvalidated"));
                                break;

                            case chargyInterfaces.SessionVerificationResult.UnknownSessionFormat:
                                marker.bindPopup(this.chargy.GetLocalizedMessage("UnknownOrInvalidChargingSessionFormat"));
                                break;

                            case chargyInterfaces.SessionVerificationResult.InplausibleMeasurement:
                                marker.bindPopup(this.chargy.GetLocalizedMessage("sessionValidationWarningsLabel"));
                                break;

                            case chargyInterfaces.SessionVerificationResult.PublicKeyNotFound:
                                marker.bindPopup(this.chargy.GetLocalizedMessage("Public key not found"));
                                break;

                            case chargyInterfaces.SessionVerificationResult.InvalidPublicKey:
                                marker.bindPopup(this.chargy.GetLocalizedMessage("Invalid public key"));
                                break;

                            case chargyInterfaces.SessionVerificationResult.InvalidSignature:
                                marker.bindPopup(this.chargy.GetLocalizedMessage("Invalid signature"));
                                break;

                            case chargyInterfaces.SessionVerificationResult.ValidSignature:
                                marker.bindPopup(this.chargy.GetLocalizedMessage("ValidChargingSession"));
                                break;

                            default:
                                break;

                        }
                    }

                }

                //#endregion

                //#region Show the vehicle's and the calibration certificates' verdict

                // Independent of the signature status below: a valid meter
                // signature says nothing about what the vehicle measured.
                try
                {
                    appendEVSessionSummary(chargingSessionDiv, chargingSession, this.evRenderOptions());
                }
                catch (exception)
                {
                    console.log("Could not show the EV verification summary of charging session '" + chargingSession["@id"] + "':" + String(exception));
                }

                //#endregion

                //#region Show verification status

                const verificationStatusDiv = chargingSessionDiv.appendChild(document.createElement('div'));
                verificationStatusDiv.className = "verificationStatus";

                if (chargingSession.verificationResult)
                {
                    switch (chargingSession.verificationResult.status)
                    {

                        case chargyInterfaces.SessionVerificationResult.Unvalidated:
                            setIconAndText(verificationStatusDiv, "fas fa-question-circle", this.chargy.GetLocalizedMessage("Unvalidated"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.UnknownCTRFormat:
                            setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Unknown charge transparency data format!"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.NoChargeTransparencyRecordsFound:
                            setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("No charge transparency records found!"));
                            break;


                        case chargyInterfaces.SessionVerificationResult.UnknownSessionFormat:
                            setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("InvalidChargingSession"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.InplausibleMeasurement:
                            verificationStatusDiv.classList.add("warning");
                            setIconAndText(verificationStatusDiv, "fas fa-exclamation-circle", this.chargy.GetLocalizedMessage("sessionValidationWarningsLabel"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.PublicKeyNotFound:
                            setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Public key not found"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.InvalidPublicKey:
                        case chargyInterfaces.SessionVerificationResult.InvalidSignature:
                            setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("InvalidChargingSession"));
                            break;

                        case chargyInterfaces.SessionVerificationResult.ValidSignature:
                            if (this.hasSessionWarnings(chargingSession)) {
                                verificationStatusDiv.classList.add("warning");
                                setIconAndText(verificationStatusDiv, "fas fa-exclamation-circle", this.chargy.GetLocalizedMessage("sessionValidationWarningsLabel"));
                            }
                            else
                                setIconAndText(verificationStatusDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("ValidChargingSession"));
                            break;

                        default:
                            setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("InvalidChargingSession"));
                            break;

                    }
                }

                //#endregion

            }

            // If there is at least one charging session show its details at once...
            const firstChargingSession = CTR.chargingSessions[0];
            if (firstChargingSession !== undefined)
                this.sessionElements.get(firstChargingSession)?.click();

            if (this.minlat ==  1000 &&
                this.maxlat == -1000 &&
                this.minlng ==  1000 &&
                this.maxlng == -1000)
            {
                this.map.setView([0, 0], 1);
            }
            else
                this.map.fitBounds([[this.minlat, this.minlng], [this.maxlat, this.maxlng]],
                                   { padding: [40, 40] });

        }

        //#endregion


        //#region Show invalid data sets

        if (CTR.invalidDataSets && CTR.invalidDataSets.length > 0)
        {

            this.invalidDataSetsScreenDiv.style.display  = "flex";

            const headlineDiv       = this.invalidDataSetsScreenDiv.appendChild(document.createElement('div'));
            headlineDiv.id          = "description";
            headlineDiv.textContent = this.chargy.GetLocalizedMessage("invalidDataSets");

            const invalidDataSetsDiv  = this.invalidDataSetsScreenDiv.appendChild(document.createElement('div'));
            invalidDataSetsDiv.id   = "invalidDataSets";

            for (const invalidDataSet of CTR.invalidDataSets)
            {

                const result = invalidDataSet.result;

                if (chargeTransparencyRecord.IsASessionCryptoResult(result))
                {

                    const invalidDataSetDiv = createDiv(invalidDataSetsDiv, "invalidDataSet");

                    const filenameDiv = createDiv(invalidDataSetDiv, "row");
                    createDiv(filenameDiv, "key",   this.chargy.GetLocalizedMessage("fileNameLabel"));
                    createDiv(filenameDiv, "value", invalidDataSet.name);

                    const resultDiv = createDiv(invalidDataSetDiv, "row");
                    createDiv(resultDiv,   "key",   this.chargy.GetLocalizedMessage("errorLabel"));
                    const valueDiv  = createDiv(resultDiv, "value");

                    if (result.message)
                        valueDiv.textContent  = this.chargy.GetLocalizedText(result.message) ?? "";

                    else
                        switch (result.status)
                        {

                            case chargyInterfaces.SessionVerificationResult.InvalidSessionFormat:
                                valueDiv.textContent  = this.chargy.GetLocalizedMessage("invalidTransparencyFormat");
                                break;

                            default:
                                valueDiv.textContent  = result.status;

                        }

                }

            }

        }

        //#endregion

    }

    //#endregion








    //#region Charging progress chart helpers

    private clearChargingSessionCharts(): void
    {

        for (const chart of this.chargingSessionCharts)
            chart.destroy();

        this.chargingSessionCharts.length = 0;

    }

    // Documents can overlap or repeat the same meter reading. Keep all
    // attestations in the underlying record, but present each reading once in
    // chronological order so tables and interval bars remain meaningful.
    private distinctValuesInTimeOrder(measurementValues: Array<chargeTransparencyRecord.IMeasurementValue>)
        : Array<chargeTransparencyRecord.IMeasurementValue>
    {

        const inTimeOrder    = measurementValues.
                                   map(measurementValue => ({
                                       measurementValue,
                                       timestamp: chargyLib.parseUTC(measurementValue.timestamp).valueOf()
                                   })).
                                   sort((entry1, entry2) => entry1.timestamp - entry2.timestamp);

        const distinctValues = new Array<chargeTransparencyRecord.IMeasurementValue>();
        let   previousTimestamp: number  | undefined;
        let   previousValue:     Decimal | undefined;

        for (const entry of inTimeOrder)
        {

            if (previousTimestamp === entry.timestamp &&
                previousValue?.equals(entry.measurementValue.value) === true)
            {
                continue;
            }

            distinctValues.push(entry.measurementValue);
            previousTimestamp = entry.timestamp;
            previousValue     = entry.measurementValue.value;

        }

        return distinctValues;

    }

    private getMeasurementValueInKWh(measurement:       chargeTransparencyRecord.IMeasurement,
                                     measurementValue:  chargeTransparencyRecord.IMeasurementValue): Decimal
    {

        const value = measurementValue.value.times(Math.pow(10, measurement.scale));

        switch (measurement.unit)
        {

            case "kWh":
            case "KILO_WATT_HOURS":
                return value;

            default:
                return value.div(1000);

        }

    }

    private formatChargingDuration(milliseconds: number): string
    {
        return formatLocalizedDuration(milliseconds, key => this.chargy.GetLocalizedMessage(key));
    }

    private formatChargingProgressTimestamp(timestamp: number): string
    {

        return chargyLib.formatLocalTimeHMS(new Date(timestamp));

    }

    private isValidMeasurementValueSignature(measurementValue: chargeTransparencyRecord.IMeasurementValue): boolean
    {

        switch (measurementValue.result?.status)
        {

            case chargyInterfaces.VerificationResult.ValidSignature:
            case chargyInterfaces.VerificationResult.ValidStartValue:
            case chargyInterfaces.VerificationResult.ValidIntermediateValue:
            case chargyInterfaces.VerificationResult.ValidStopValue:
                return true;

            default:
                return false;

        }

    }

    private getMeasurementValueSignatureStatusText(measurementValue: chargeTransparencyRecord.IMeasurementValue): string
    {

        if (measurementValue.result == null)
            return this.chargy.GetLocalizedMessage("Invalid signature");

        switch (measurementValue.result.status)
        {

            case chargyInterfaces.VerificationResult.ValidationError:

                if      (measurementValue.errors                    &&
                         measurementValue.errors.length         > 0 &&
                         measurementValue.errors[0]            != null)
                    return getTextFromMultilanguageText(measurementValue.errors[0].message, this.UILanguage, this.chargy.GetLocalizedMessage("GeneralError"));

                else if (measurementValue.result.errors             &&
                         measurementValue.result.errors.length  > 0 &&
                         measurementValue.result.errors[0]     != null)
                    return getTextFromMultilanguageText(measurementValue.result.errors[0].message, this.UILanguage, this.chargy.GetLocalizedMessage("GeneralError"));

                return this.chargy.GetLocalizedMessage("GeneralError");

            case chargyInterfaces.VerificationResult.UnknownCTRFormat:
                return this.chargy.GetLocalizedMessage("Unknown charge transparency data format!");

            case chargyInterfaces.VerificationResult.EnergyMeterNotFound:
                return this.chargy.GetLocalizedMessage("Energy meter not found");

            case chargyInterfaces.VerificationResult.PublicKeyNotFound:
                return this.chargy.GetLocalizedMessage("Public key not found");

            case chargyInterfaces.VerificationResult.InvalidPublicKey:
                return this.chargy.GetLocalizedMessage("Invalid public key");

            case chargyInterfaces.VerificationResult.InvalidSignature:
                return this.chargy.GetLocalizedMessage("Invalid signature");

            case chargyInterfaces.VerificationResult.InvalidStartValue:
                return this.chargy.GetLocalizedMessage("Invalid start value");

            case chargyInterfaces.VerificationResult.InvalidIntermediateValue:
                return this.chargy.GetLocalizedMessage("Invalid intermediate value");

            case chargyInterfaces.VerificationResult.InvalidStopValue:
                return this.chargy.GetLocalizedMessage("Invalid stop value");

            case chargyInterfaces.VerificationResult.NoOperation:
                return this.chargy.GetLocalizedMessage("Meter value");

            case chargyInterfaces.VerificationResult.StartValue:
                return this.chargy.GetLocalizedMessage("Start value");

            case chargyInterfaces.VerificationResult.IntermediateValue:
                return this.chargy.GetLocalizedMessage("Intermediate value");

            case chargyInterfaces.VerificationResult.StopValue:
                return this.chargy.GetLocalizedMessage("End value");

            case chargyInterfaces.VerificationResult.ValidSignature:
                return this.chargy.GetLocalizedMessage("Valid signature");

            case chargyInterfaces.VerificationResult.ValidStartValue:
                return this.chargy.GetLocalizedMessage("Valid start value");

            case chargyInterfaces.VerificationResult.ValidIntermediateValue:
                return this.chargy.GetLocalizedMessage("Valid intermediate value");

            case chargyInterfaces.VerificationResult.ValidStopValue:
                return this.chargy.GetLocalizedMessage("Valid stop value");

            default:
                return this.chargy.GetLocalizedMessage("Invalid signature");

        }

    }

    private getChargingProgressChartData(measurement:  chargeTransparencyRecord.IMeasurement,
                                         mode:         ChargingProgressChartMode): ChargingProgressChartData | null
    {

        const measurementValues = this.distinctValuesInTimeOrder(measurement.values);

        if (measurementValues.length <= 2)
            return null;

        const points: ChargingProgressChartPoint[] = [];
        const tickTimestamps: number[] = [];
        const tickStatuses: ChargingProgressTickStatus[] = [];
        let   previousValue: Decimal | null = null;
        let   previousTimestamp: number | null = null;

        for (const measurementValue of measurementValues)
        {

            const currentValue     = this.getMeasurementValueInKWh(measurement, measurementValue);
            const currentTimestamp = chargyLib.parseUTC(measurementValue.timestamp).valueOf();

            if (previousTimestamp !== null && currentTimestamp <= previousTimestamp)
                continue;

            tickTimestamps.push(currentTimestamp);
            tickStatuses.push({
                timestamp:        currentTimestamp,
                isValidSignature: this.isValidMeasurementValueSignature(measurementValue)
            });

            if (previousValue     !== null &&
                previousTimestamp !== null)
            {
                const chargedEnergy = currentValue.minus(previousValue);
                const elapsedHours  = (currentTimestamp - previousTimestamp) / 3600000;
                const chartValue    = mode === "power" && elapsedHours > 0
                                          ? chargedEnergy.div(elapsedHours)
                                          : chargedEnergy;

                points.push({
                    x:                   previousTimestamp + (currentTimestamp - previousTimestamp) / 2,
                    y:                   parseFloat(chartValue.toFixed(3)),
                    start:               previousTimestamp,
                    end:                 currentTimestamp,
                    intervalLabel:       this.formatChargingProgressTimestamp(previousTimestamp) + " - " +
                                         this.formatChargingProgressTimestamp(currentTimestamp),
                    isValidSignature:    this.isValidMeasurementValueSignature(measurementValue),
                    signatureStatusText: this.getMeasurementValueSignatureStatusText(measurementValue)
                });
            }

            previousValue     = currentValue;
            previousTimestamp = currentTimestamp;

        }

        if (points.length === 0)
            return null;

        return mode === "power"
            ? {
                  points,
                  tickTimestamps,
                  tickStatuses,
                  unit:         "KW",
                  datasetLabel: this.chargy.GetLocalizedMessage("chargingProgressPowerDatasetLabel"),
                  yAxisLabel:   this.chargy.GetLocalizedMessage("chargingProgressPowerYAxisLabel")
              }
            : {
                  points,
                  tickTimestamps,
                  tickStatuses,
                  unit:         "kWh",
                  datasetLabel: this.chargy.GetLocalizedMessage("chargingProgressEnergyDatasetLabel"),
                  yAxisLabel:   this.chargy.GetLocalizedMessage("chargingProgressEnergyYAxisLabel")
              };

    }

    private createChargingProgressChart(chartFrame:   HTMLDivElement,
                                        measurement:  chargeTransparencyRecord.IMeasurement,
                                        mode:         ChargingProgressChartMode): ChargingProgressChart | null
    {

        const chartData = this.getChargingProgressChartData(measurement, mode);

        if (!chartData)
            return null;

        const canvas                  = chartFrame.appendChild(document.createElement('canvas'));
        const unit                    = chartData.unit;
        const lastTickIndex           = chartData.tickTimestamps.length - 1;
        const lastTickTimestamp       = chartData.tickTimestamps[lastTickIndex];
        if (lastTickTimestamp === undefined)
            return null;
        const previousTickTimestamp   = chartData.tickTimestamps[lastTickIndex - 1] ?? lastTickTimestamp;
        const rightAxisPadding        = Math.max(1, lastTickTimestamp - previousTickTimestamp) * 0.35;
        const intervalBarPlugin: Plugin<'bar'> = {
            id: "chargingProgressIntervalBars",
            afterBuildTicks: (_chart, args): void => {

                if (args.scale.id === "x")
                    args.scale.ticks = chartData.tickTimestamps.map(timestamp => ({ value: timestamp }));

            },
            beforeDatasetsDraw: (chart): void => {

                const xScale = chart.scales["x"];
                const meta   = chart.getDatasetMeta(0);

                if (xScale == null)
                    return;

                meta.data.forEach((element, index) => {

                    const point = chartData.points[index];

                    if (point == null)
                        return;

                    const startX = xScale.getPixelForValue(point.start);
                    const endX   = xScale.getPixelForValue(point.end);
                    const bar    = element as unknown as { x: number; width: number };

                    bar.x     = startX + (endX - startX) / 2;
                    bar.width = Math.max(1, Math.abs(endX - startX));

                });

            },
            afterDraw: (chart): void => {

                const xScale = chart.scales["x"];

                if (xScale == null)
                    return;

                const ctx        = chart.ctx;
                const radius     = 6;
                const tickCenterY = chart.chartArea.bottom + 18;

                ctx.save();
                ctx.font         = "11px sans-serif";
                ctx.textBaseline = "middle";

                for (const tickStatus of chartData.tickStatuses)
                {

                    const tickLabel   = this.formatChargingProgressTimestamp(tickStatus.timestamp);
                    const tickX       = xScale.getPixelForValue(tickStatus.timestamp);
                    const textWidth   = ctx.measureText(tickLabel).width;
                    const iconCenterX = Math.min(
                                            chart.width - radius - 2,
                                            tickX + textWidth / 2 + radius + 5
                                        );

                    ctx.beginPath();
                    ctx.fillStyle = tickStatus.isValidSignature
                                        ? "#5aad31"
                                        : "#d94841";
                    ctx.arc(iconCenterX, tickCenterY, radius, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = "#ffffff";
                    ctx.lineWidth   = 1.7;
                    ctx.lineCap     = "round";
                    ctx.lineJoin    = "round";
                    ctx.beginPath();

                    if (tickStatus.isValidSignature)
                    {
                        ctx.moveTo(iconCenterX - 3.2, tickCenterY - 0.2);
                        ctx.lineTo(iconCenterX - 1.0, tickCenterY + 2.3);
                        ctx.lineTo(iconCenterX + 3.4, tickCenterY - 3.0);
                    }
                    else
                    {
                        ctx.moveTo(iconCenterX - 2.6, tickCenterY - 2.6);
                        ctx.lineTo(iconCenterX + 2.6, tickCenterY + 2.6);
                        ctx.moveTo(iconCenterX + 2.6, tickCenterY - 2.6);
                        ctx.lineTo(iconCenterX - 2.6, tickCenterY + 2.6);
                    }

                    ctx.stroke();
                    ctx.font = "11px sans-serif";

                }

                ctx.restore();

            }
        };

        const chart = new Chart(canvas, {
            type: 'bar',
            data: {
                datasets: [{
                    label:           chartData.datasetLabel,
                    data:            chartData.points as unknown as number[],
                    backgroundColor: "rgba(48, 126, 181, 0.72)",
                    borderColor:     "rgba(44, 74, 96, 0.95)",
                    borderWidth:     1,
                    borderRadius:    0,
                    borderSkipped:   false,
                    categoryPercentage: 1,
                    barPercentage:      1
                }]
            },
            options: {
                responsive:          true,
                maintainAspectRatio: false,
                layout: {
                    padding: {
                        right: 18
                    }
                },
                parsing: {
                    xAxisKey: "x",
                    yAxisKey: "y"
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        displayColors: false,
                        callbacks: {
                            title: (context: Array<TooltipItem<'bar'>>): string => {
                                const raw = context[0]?.raw as ChargingProgressChartPoint | undefined;
                                return raw?.intervalLabel ?? "";
                            },
                            label: (context: TooltipItem<'bar'>): string[] => {
                                const value = typeof context.parsed.y === "number"
                                    ? context.parsed.y
                                    : Number(context.raw);
                                const raw = context.raw as ChargingProgressChartPoint | undefined;
                                const valueText = mode === "power"
                                    ? "Ø " + value.toString() + " " + unit
                                    : (value >= 0 ? "+" : "") + value.toString() + " " + unit;

                                return [
                                    valueText,
                                    (raw?.isValidSignature === true ? "✅ " : "❌ ") +
                                    (raw?.signatureStatusText ?? this.chargy.GetLocalizedMessage("Invalid signature"))
                                ];
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        type: "linear",
                        min:  chartData.tickTimestamps[0],
                        max:  lastTickTimestamp + rightAxisPadding,
                        offset: false,
                        grid: {
                            offset: false
                        },
                        ticks: {
                            callback: (value): string => {
                                const timestamp = typeof value === "number"
                                    ? value
                                    : parseFloat(value);
                                return Number.isFinite(timestamp)
                                    ? this.formatChargingProgressTimestamp(timestamp)
                                    : value.toString();
                            }
                        },
                        title: {
                            display: true,
                            text:    this.chargy.GetLocalizedMessage("Timestamp")
                        }
                    },
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text:    chartData.yAxisLabel + " (" + unit + ")"
                        }
                    }
                }
            },
            plugins: [
                intervalBarPlugin
            ]
        });

        this.chargingSessionCharts.push(chart);
        return chart;

    }

    private createMeasurementValuesViewLinks(viewLinksDiv:          HTMLDivElement,
                                             measurementRowsDiv:    HTMLDivElement,
                                             chartDiv:              HTMLDivElement,
                                             chartFrame:            HTMLDivElement,
                                             measurement:           chargeTransparencyRecord.IMeasurement): void
    {

        let   chart: ChargingProgressChart | null = null;

        const showRows = (): void => {
            this.measurementValuesViewMode = "measurements";
            measurementRowsDiv.style.display = "";
            chartDiv.style.display           = "none";
            setActive(measurementsButton);
        };

        const showChart = (mode: ChargingProgressChartMode, button: HTMLButtonElement): void => {

            this.measurementValuesViewMode   = mode;
            measurementRowsDiv.style.display = "none";
            chartDiv.style.display           = "block";

            if (chart !== null) {
                chart.destroy();

                const chartIndex = this.chargingSessionCharts.indexOf(chart);
                if (chartIndex >= 0)
                    this.chargingSessionCharts.splice(chartIndex, 1);

                clearElement(chartFrame);
            }

            chart = this.createChargingProgressChart(chartFrame, measurement, mode);
            setActive(button);

        };

        const setActive = (activeButton: HTMLButtonElement): void => {
            for (const button of [ measurementsButton, energyButton, powerButton ]) {
                button.classList.toggle("activated", button === activeButton);
                button.disabled = button === activeButton;
            }
        };

        const measurementsButton       = viewLinksDiv.appendChild(document.createElement('button'));
        measurementsButton.type        = "button";
        measurementsButton.className   = "viewLink";
        measurementsButton.textContent = this.chargy.GetLocalizedMessage("Meter Values");

        const energyButton             = viewLinksDiv.appendChild(document.createElement('button'));
        energyButton.type              = "button";
        energyButton.className         = "viewLink";
        energyButton.textContent       = this.chargy.GetLocalizedMessage("chargingProgressEnergyLinkLabel");

        const powerButton              = viewLinksDiv.appendChild(document.createElement('button'));
        powerButton.type               = "button";
        powerButton.className          = "viewLink";
        powerButton.textContent        = this.chargy.GetLocalizedMessage("chargingProgressPowerLinkLabel");

        measurementsButton.onclick = showRows;
        energyButton.onclick       = (): void => { showChart("energy", energyButton); };
        powerButton.onclick        = (): void => { showChart("power",  powerButton); };

        chartDiv.style.display = "none";

        switch (this.measurementValuesViewMode)
        {

            case "energy":
                showChart("energy", energyButton);
                break;

            case "power":
                showChart("power", powerButton);
                break;

            default:
                showRows();
                break;

        }

    }

    //#endregion

    private hasSessionPOIContext(owner: object): boolean {
        return hasSessionPOIContext(this.sessionPOISources.get(owner), this.livePOIStates.get(owner) !== undefined);
    }

    private mountSessionPOI(parent: HTMLElement, owner: object, evseId: string | undefined, sessionId: string, count: number,
        sourceSession?: chargeTransparencyRecord.IChargingSession): void {
        this.sessionPOIPanel?.dispose(); this.sessionPOIPanel = null;
        const sources   = this.sessionPOISources.get(owner) ?? [];
        const liveState = this.livePOIStates.get(owner);
        if (!hasSessionPOIContext(sources, liveState !== undefined))
            return;
        if (evseId === undefined) {
            const invalid = sources.find(item => item.error !== undefined);
            if (invalid !== undefined)
                throw new Error(invalid.error);
            const root = parent.appendChild(document.createElement('section'));
            root.className = 'sessionPOI';
            root.appendChild(document.createElement('p')).textContent = this.chargy.GetLocalizedMessage('poiSessionNoEVSE');
            return;
        }
        const evidence = evidenceForSession(sources, evseId, sessionId, count);
        if (evidence === undefined && liveState === undefined)
            return;
        const root = parent.appendChild(document.createElement('section'));
        root.className = 'sessionPOI';
        let priceDocument:SessionPriceDocument|undefined=evidence?.priceEvidence===undefined?undefined:{
            text:evidence.priceEvidence,origin:evidence.priceSource?.origin??'embedded',sourceURL:evidence.priceSource?.sourceURL??'input:session',receivedAt:evidence.priceSource?.receivedAt??new Date().toISOString()
        };
        let stationForPrices:JSONValue|undefined=evidence?.document===undefined?undefined:parseJSON(evidence.document.text);
        if(stationForPrices===undefined&&evidence?.historicalEvidence!==undefined)stationForPrices=parseHistoricalMeterEvidence(parseJSON(evidence.historicalEvidence)).versions[0]?.proof;
        const checkHistory = async (policyId: string, signal: AbortSignal): Promise<{
            readonly evidence: Awaited<ReturnType<POITrustService['verifyHistoricalMeterEvidence']>>['evidence'];
            readonly readings: Awaited<ReturnType<typeof verifyHistoricalOCMFSession>>;
            readonly context: Awaited<ReturnType<POITrustService['resolveHistorical']>>;
        }> => {
            if (sourceSession === undefined || evidence?.historicalEvidence === undefined) throw new Error('Original session and historical evidence required');
            const service = new POITrustService(this.trustStore,bundledTrustedPublicKeys);
            const material = ocmfSessionMaterial(sourceSession);
            const times = (sourceSession.measurements ?? []).flatMap(measurement => measurement.values.map(value => Date.parse(value.timestamp)));
            const checked = await service.verifyHistoricalMeterEvidence(policyId,parseJSON(evidence.historicalEvidence),{
                evseId,meterSerialNumber:material.meterSerialNumber,measurementTimes:times,keyFormat:'spki-der'
            },signal);
            signal.throwIfAborted();
            const readings = await verifyHistoricalOCMFSession(this.chargy,sourceSession,checked.evidence.bindings,{signal});
            const current = await service.resolveHistorical(policyId); signal.throwIfAborted();
            if (current.keyStatementDigest !== checked.context.keyStatementDigest || current.evaluatedAt > checked.context.validUntil ||
                JSON.stringify(current.authorizedHolders) !== JSON.stringify(checked.context.authorizedHolders) || current.requiredConsensus !== checked.context.requiredConsensus)
                throw new Error('Historical authorization changed or expired during verification');
            return { ...checked,readings };
        };
        const checkPrices=async(policyId:string,signal:AbortSignal,supplied?:SessionPriceDocument):Promise<SessionPriceCheck&{readonly context:Awaited<ReturnType<POITrustService['resolveHistorical']>>}>=>{
            if(sourceSession===undefined)throw new Error('Original session required for price binding');
            const document=supplied??priceDocument;if(document===undefined)throw new Error('No original price evidence supplied');
            const service=new POITrustService(this.trustStore,bundledTrustedPublicKeys),subject=await readOCMFSessionPriceContext(this.chargy,sourceSession);
            const parsed=parseSessionPriceEvidence(parseJSON(document.text));
            const checkedMeter=await service.verifyHistoricalMeterEvidence(policyId,{
                '@context':HISTORICAL_METER_EVIDENCE_CONTEXT,EVSEId:evseId,versions:[{chargingStationProof:parsed.proof}]
            },{evseId,meterSerialNumber:subject.meterSerialNumber,measurementTimes:[subject.chargingStarted],keyFormat:'spki-der'},signal);
            const binding=checkedMeter.evidence.bindings[0];if(binding===undefined)throw new Error('No start-meter key association');
            signal.throwIfAborted();const start=await verifyOCMFPriceStart(this.chargy,sourceSession,subject,binding,{signal});
            signal.throwIfAborted();
            const related=evidence?.historicalEvidence===undefined?[]:parseHistoricalMeterEvidence(parseJSON(evidence.historicalEvidence)).versions.flatMap(version=>version.checkpoints);
            const checked=await service.verifySessionPriceEvidence(policyId,parseJSON(document.text),subject,related,signal);
            if(!checkedMeter.consistency.accepted&&checked.consistency.accepted)throw new POIHistoryError(checkedMeter.consistency);
            const current=await service.resolveHistorical(policyId);signal.throwIfAborted();
            if(current.keyStatementDigest!==checkedMeter.context.keyStatementDigest||current.evaluatedAt>checkedMeter.context.validUntil||
                JSON.stringify(current.authorizedHolders)!==JSON.stringify(checkedMeter.context.authorizedHolders)||current.requiredConsensus!==checkedMeter.context.requiredConsensus||
                current.evaluatedAt>checked.context.validUntil||current.requiredConsensus!==checked.context.requiredConsensus||current.keyStatementDigest!==checked.context.keyStatementDigest||JSON.stringify(current.authorizedHolders)!==JSON.stringify(checked.context.authorizedHolders))throw new Error('Price authorization changed during verification');
            const rates=compareOCMFPriceRates(subject,checked.price.selected?.rates);
            await service.assertPublicationPolicy(checked.publicationPolicyRevision);signal.throwIfAborted();
            return {...checked,start,rates,document};
        };
        const saveEvidence=async(policyId:string,signal:AbortSignal):Promise<void>=>{
            if(evidence?.historicalEvidence!==undefined)await checkHistory(policyId,signal);
            if(priceDocument!==undefined)await checkPrices(policyId,signal);
            const checked=await new POITrustService(this.trustStore,bundledTrustedPublicKeys).resolveHistorical(policyId);
            if(this.currentChargeTransparencyRecord!==owner&&this.currentChargeTransparencyLiveLink!==owner)throw new Error('The session changed before archiving');
            const snapshot=await this.trustStore.trustSnapshot(policyId);signal.throwIfAborted();
            const policySnapshot=JSON.stringify({purpose:'audit-only; never restored as authorization',checkedAt:checked.evaluatedAt,
                anchorQRCode:checked.evidence.anchorQRCode,keyStatement:checked.evidence.keyStatement,trustedKeys:snapshot.record?.trustedKeys,deletedBundledKeys:[...snapshot.deleted],
                inputEvidence:evidence?.historicalSource,priceEvidenceSource:priceDocument===undefined?undefined:{origin:priceDocument.origin,sourceURL:priceDocument.sourceURL,receivedAt:priceDocument.receivedAt},
                timeBasis:'signed-measurement-timestamps',independentTime:'not-proven'});
            const exported=JSON.parse(this.getChargeTransparencyRecordExportJSON(this.currentChargeTransparencyLiveLink===owner?this.currentLiveLinkMeterValues??undefined:undefined,owner)) as Record<string,unknown>,poi=exported['poiEvidence'];
            if(poi===null||typeof poi!=='object')throw new Error('Original POI evidence required for archive');
            (poi as Record<string,unknown>)['archiveAudit']=policySnapshot;
            await new SessionEvidenceStore().save({anchorPolicyId:policyId,evseId,sessionId,document:JSON.stringify(exported,null,4),policySnapshot},signal);
        };
        const panel = new SessionPOIPanel(root, this.trustStore, bundledTrustedPublicKeys, evseId, evidence,
            key => this.chargy.GetLocalizedMessage(key), this.UILanguage, this.transportAllowances,
            bootstrap => { this.showQRCodeScannerTrustAnchor({ anchor: bootstrap.anchor, text: bootstrap.anchor.toQRCode() }, bootstrap.document,evidence?.historicalEvidence !== undefined||evidence?.priceEvidence!==undefined); }, {
                check: async (proof, signal): Promise<SessionMeterKeyCheck> => {
                    stationForPrices=parseJSON(proof.document.text);
                    const service = new POITrustService(this.trustStore, bundledTrustedPublicKeys);
                    const declared = proof.station.evses.find(item => item['@id'] === evseId)?.['energyMeter'];
                    const serial = sourceSession === undefined
                        ? isObject(declared) && typeof declared['serialNumber'] === 'string'
                            ? declared['serialNumber'] : undefined
                        : ocmfSessionMaterial(sourceSession).meterSerialNumber;
                    if (serial === undefined) throw new Error('The proof provides no unambiguous EVSE meter serial number');
                    const { binding,context:authorized } = await service.verifyMeterKey(proof.context.anchorPolicyId, parseJSON(proof.document.text), {
                        evseId, meterSerialNumber: serial, keyFormat: 'spki-der'
                    },signal);
                    signal.throwIfAborted();
                    const result = sourceSession === undefined ? undefined
                        : await verifyOCMFSessionWithMeterKey(this.chargy, sourceSession, binding, { signal });
                    signal.throwIfAborted();
                    // A key check is not an authorization lease: withdrawal during crypto work must take effect too.
                    const current = await service.resolve(proof.context.anchorPolicyId);
                    if (current.keyStatementDigest !== binding.evidence.keyStatementDigest || current.evaluatedAt > binding.evidence.validUntil ||
                        JSON.stringify(current.authorizedHolders) !== JSON.stringify(authorized.authorizedHolders) || current.requiredConsensus !== authorized.requiredConsensus)
                        throw new Error('The meter-key authorization changed or expired while readings were being checked');
                    signal.throwIfAborted();
                    if(this.currentChargeTransparencyLiveLink===owner){
                        const existing=this.livePOIStates.get(owner),raw=this.liveOriginalInputs.get(owner);
                        if(existing!==undefined){existing.evidence=existing.evidence.map(item=>({...item,document:proof.document}));this.sessionPOISources.set(owner,existing.evidence);}
                        else if(raw!==undefined){
                            const prepared=prepareLivePOIState(raw,[{evseId,document:proof.document}]);prepared.policyId=proof.context.anchorPolicyId;
                            this.livePOIStates.set(owner,prepared);this.sessionPOISources.set(owner,prepared.evidence);
                        }
                    }
                    return { binding, ...(result === undefined ? {} : { result }) };
                },
                showReading: (value): void => { this.showMeasurementCryptoDetails(value); }
            }, evidence?.historicalEvidence === undefined || sourceSession === undefined ? undefined : {
                check: checkHistory,
                showReading: (value): void => { this.showMeasurementCryptoDetails(value); },
                save:saveEvidence
            },sourceSession===undefined&&liveState===undefined?undefined:{
                waitingForStart:sourceSession===undefined,
                get hasEvidence():boolean{return priceDocument!==undefined;},
                check:checkPrices,
                loadPublication:async(policyId,signal):Promise<SessionPriceCheck>=>{
                    const original=await checkPrices(policyId,signal),policy=await new POIWitnessTrustStore().snapshot();
                    const selected=original.price.selected;if(selected===undefined||original.price.publication!=='valid')throw new Error('An included selected price is required');
                    const result=await loadPricePublicationReceipts(original.document,policy,{roamingNetworkId:original.context.roamingNetworkId,evseId,digest:selected.digest,...pricePublicationOfferHashes(PriceStatement.parse(selected.statement),selected.tariff),checkpointIds:original.price.checkpointIds},
                        async document=>{
                            const checked=await checkPrices(policyId,signal,document);
                            if(checked.price.publicationBeforeStart!=='witnessed-before-signed-start')throw new Error('The received receipts do not meet the locally authorized pre-start witness quorum');
                            return checked;
                        },{signal,allowances:this.transportAllowances});
                    if((await new POIWitnessTrustStore().snapshot()).revision!==policy.revision)throw new Error('Witness policy changed during retrieval');signal.throwIfAborted();
                    priceDocument=result.document;
                    const existing=this.sessionPOISources.get(owner)??[],base=existing.find(item=>item.evseId===evseId&&item.sessionId===sessionId)??evidence??{evseId,sessionId};
                    this.sessionPOISources.set(owner,replaceSessionPOIEvidence(existing,{...base,priceEvidence:result.document.text,priceSource:{origin:result.document.origin,sourceURL:result.document.sourceURL,receivedAt:result.document.receivedAt}},sessionId,count));
                    if(liveState!==undefined)liveState.evidence=this.sessionPOISources.get(owner)??[];
                    return result;
                },
                load:async(policyId,signal):Promise<SessionPriceCheck>=>{
                    const current=await new POITrustService(this.trustStore,bundledTrustedPublicKeys).resolveHistorical(policyId);
                    const result=await loadSessionPriceEvidence(TrustAnchor.parse(current.evidence.anchorQRCode).urls,evseId,stationForPrices??null,async document=>{
                        const checked=await checkPrices(policyId,signal,document);
                        if(checked.price.signatures!=='valid'||checked.price.selected===undefined)throw new Error(checked.price.diagnostics.join('; '));
                        return checked;
                    },{signal,allowances:this.transportAllowances});
                    signal.throwIfAborted();
                    priceDocument=result.document;
                    const updated:SessionPOIEvidence={...(evidence??{evseId,sessionId}),priceEvidence:result.document.text,
                        priceSource:{origin:result.document.origin,sourceURL:result.document.sourceURL,receivedAt:result.document.receivedAt},
                        ...(evidence?.bootstrap===undefined?{bootstrap:{anchor:TrustAnchor.parse(result.context.evidence.anchorQRCode),document:result.context.evidence.keyStatement}}:{})};
                    const existing=this.sessionPOISources.get(owner)??[];
                    this.sessionPOISources.set(owner,replaceSessionPOIEvidence(existing,updated,sessionId,count));
                    if(liveState!==undefined){liveState.evidence=this.sessionPOISources.get(owner)??[];if(result.price.applicability==='bound'&&result.start.signaturesValid&&result.rates.status==='rates-match'&&result.price.publication!=='invalid')liveState.pricePinned=true;}
                    return result;
                },
                ...(evidence?.historicalEvidence===undefined?{save:saveEvidence}:{})

            },liveState===undefined?undefined:{
                get policyId():string{return liveState.policyId;},get priceChanged():boolean{return liveState.priceChanged;},
                selected:(id:string):void=>{
                    if(liveState.policyId!==id)this.liveLinkRequestController?.abort();
                    liveState.policyId=id;
                },
                check:async(_id,signal):Promise<LivePOICheck>=>{
                    const checked=await checkLivePOISession(this.chargy,new POITrustService(this.trustStore,bundledTrustedPublicKeys),liveState,sourceSession,signal);
                    if(checked.stage==='complete'&&this.currentChargeTransparencyLiveLink===owner){this.stopLiveLinkRefresh();this.renderLiveLinkPollStatus();}
                    return checked;
                }
            });
        this.sessionPOIPanel = panel;
        void panel.mount();
    }

    private showSessionPOIError(parent: HTMLElement, error: unknown): void {
        const root = parent.appendChild(document.createElement('section'));
        root.className = 'sessionPOI'; root.setAttribute('role', 'alert');
        root.appendChild(document.createElement('p')).textContent = this.chargy.GetLocalizedMessage('poiSessionAssociationFailed');
        const details = root.appendChild(document.createElement('details'));
        details.appendChild(document.createElement('summary')).textContent = this.chargy.GetLocalizedMessage('poiDiagnostics');
        details.appendChild(document.createElement('pre')).textContent = error instanceof Error ? error.message : String(error);
    }

    private evRenderOptions(): chargyLib.IEVRenderOptions {
        return {
            localize:  key => this.chargy.GetLocalizedMessage(key),
            language:  this.UILanguage
        };
    }

    //#region showChargingSessionDetails    (chargingSession)

    private showChargingSessionDetails(chargingSession: chargeTransparencyRecord.IChargingSession) : void
    {

        try
        {

            this.clearChargingSessionCharts();
            this.sessionPOIPanel?.dispose(); this.sessionPOIPanel = null;
            clearElement(this.detailedInfosDiv);
            try {
                const owner = this.currentChargeTransparencyLiveLink ?? this.currentChargeTransparencyRecord;
                if (owner !== null && this.hasSessionPOIContext(owner))
                    this.mountSessionPOI(this.detailedInfosDiv, owner, sessionEVSEId(chargingSession), chargyLib.asString(this.currentChargeTransparencyLiveLink?.['@id'])??chargingSession['@id'],
                        this.currentChargeTransparencyLiveLink === null ? this.currentChargeTransparencyRecord?.chargingSessions?.length ?? 0 : 1, chargingSession);
            }
            catch (error) { this.showSessionPOIError(this.detailedInfosDiv, error); }

            try
            {
                appendEVSessionPanel(this.detailedInfosDiv, chargingSession, this.evRenderOptions());
            }
            catch (exception)
            {
                console.log("Could not show the EV verification of charging session '" + chargingSession["@id"] + "':" + String(exception));
            }

            if (chargingSession.measurements)
            {
                for (const measurement of chargingSession.measurements)
                {

                    measurement.chargingSession         = chargingSession;

                    const detailedInfosHeadlineDiv        = this.detailedInfosDiv.appendChild(document.createElement('div'));
                    detailedInfosHeadlineDiv.className    = "headline";
                    detailedInfosHeadlineDiv.textContent  = this.chargy.GetLocalizedMessage("Charging Session Information");

                    //#region Show Charging Station Infos

                    if (measurement.chargingSession.chargingStation != null &&
                       (measurement.chargingSession.chargingStation["@id"] !== "DE*GEF*STATION*CHARGY*1" ||
                        measurement.chargingSession.chargingStation.manufacturer                         ||
                        measurement.chargingSession.chargingStation.model                                ||
                        (measurement.chargingSession.chargingStation.hardware?.serialNumber != null && measurement.chargingSession.chargingStation.hardware.serialNumber !== "")                ||
                        (measurement.chargingSession.chargingStation.firmware?.version != null && measurement.chargingSession.chargingStation.firmware.version !== "")                     ||
                        measurement.chargingSession.chargingStation.legalCompliance))
                    {

                        const chargingStationInfosDiv  = createDiv(this.detailedInfosDiv, "chargingStationInfos");
                                                         createDiv(chargingStationInfosDiv, "headline2",
                                                                   this.chargy.GetLocalizedMessage("Charging Station"));

                        if (measurement.chargingSession.chargingStation["@id"] &&
                            measurement.chargingSession.chargingStation["@id"].length > 0 &&
                            measurement.chargingSession.chargingStation["@id"] !== "DE*GEF*STATION*CHARGY*1")
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "chargingStationId",
                                              this.chargy.GetLocalizedMessage("Identification"),
                                              measurement.chargingSession.chargingStation["@id"]);
                        }

                        const manufacturer = getObjectName(measurement.chargingSession.chargingStation.manufacturer);
                        if (manufacturer.length > 0)
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "manufacturer",
                                              this.chargy.GetLocalizedMessage("Manufacturer"),
                                              manufacturer);
                        }

                        const model = getObjectName(measurement.chargingSession.chargingStation.model);
                        if (model.length > 0)
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "model",
                                              this.chargy.GetLocalizedMessage("Model"),
                                              model);
                        }

                        if (measurement.chargingSession.chargingStation.hardware?.serialNumber != null &&
                            measurement.chargingSession.chargingStation.hardware.serialNumber.length > 0)
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "serialNumber",
                                              this.chargy.GetLocalizedMessage("Serial Number"),
                                              measurement.chargingSession.chargingStation.hardware.serialNumber);
                        }

                        if (measurement.chargingSession.chargingStation.firmware?.version != null &&
                            measurement.chargingSession.chargingStation.firmware.version.length > 0)
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "firmwareVersion",
                                              this.chargy.GetLocalizedMessage("Firmware Version"),
                                              measurement.chargingSession.chargingStation.firmware.version);
                        }

                        if (measurement.chargingSession.chargingStation.legalCompliance?.freeText != null &&
                            measurement.chargingSession.chargingStation.legalCompliance.freeText.length > 0)
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "legalCompliance",
                                              this.chargy.GetLocalizedMessage("Legal Compliance"),
                                              measurement.chargingSession.chargingStation.legalCompliance.freeText);
                        }

                        if (measurement.chargingSession.chargingStation.legalCompliance?.conformity &&
                            measurement.chargingSession.chargingStation.legalCompliance.conformity.length > 0 &&
                            measurement.chargingSession.chargingStation.legalCompliance.conformity[0]?.freeText != null &&
                            measurement.chargingSession.chargingStation.legalCompliance.conformity[0].freeText.length > 0)
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "conformity",
                                              this.chargy.GetLocalizedMessage("Conformity"),
                                              measurement.chargingSession.chargingStation.legalCompliance.conformity[0].freeText);
                        }

                        if (measurement.chargingSession.chargingStation.legalCompliance?.calibration &&
                            measurement.chargingSession.chargingStation.legalCompliance.calibration.length > 0 &&
                            measurement.chargingSession.chargingStation.legalCompliance.calibration[0]?.freeText != null &&
                            measurement.chargingSession.chargingStation.legalCompliance.calibration[0].freeText.length > 0)
                        {
                            createKeyValueDiv(chargingStationInfosDiv, "calibration",
                                              this.chargy.GetLocalizedMessage("Calibration"),
                                              measurement.chargingSession.chargingStation.legalCompliance.calibration[0].freeText);
                        }

                    }

                    //#endregion

                    //#region Show Energy Meter Infos...

                    //#region Show Energy Meter details...

                    const energyMeterInfosDiv = createDiv(this.detailedInfosDiv, "energyMeterInfos");
                                                createDiv(energyMeterInfosDiv, "headline2",
                                                          this.chargy.GetLocalizedMessage("Energy Meter"));

                    const meter = this.chargy.GetMeter(measurement.energyMeterId);
                    if (meter != null)
                    {

                            createKeyValueDiv(energyMeterInfosDiv, "meterId",
                                              this.chargy.GetLocalizedMessage("Serial Number"),
                                              measurement.energyMeterId);

                        const meterManufacturer = getObjectName(meter.manufacturer);
                        if (meterManufacturer.length > 0)
                            createKeyValueDiv(energyMeterInfosDiv, "meterManufacturer",
                                              this.chargy.GetLocalizedMessage("Manufacturer"),
                                              meterManufacturer);

                        const meterModel = getObjectName(meter.model);
                        if (meterModel.length > 0)
                            createKeyValueDiv(energyMeterInfosDiv, "meterModel",
                                              this.chargy.GetLocalizedMessage("Model"),
                                              meterModel);

                        if (meter.hardware?.revision != null &&
                            meter.hardware.revision.length > 0)
                            createKeyValueDiv(energyMeterInfosDiv, "meterHardwareVersion",
                                              this.chargy.GetLocalizedMessage("Hardware Version"),
                                              meter.hardware.revision);

                        if (meter.firmware?.version != null &&
                            meter.firmware.version.length > 0)
                            createKeyValueDiv(energyMeterInfosDiv, "meterFirmwareVersion",
                                              this.chargy.GetLocalizedMessage("Firmware Version"),
                                              meter.firmware.version);

                    }

                    //#endregion

                    //#region ...or just show the Energy Meter Identification

                    else
                        createKeyValueDiv(energyMeterInfosDiv, "meterId",
                                          this.chargy.GetLocalizedMessage("Meter serial number"),
                                          measurement.energyMeterId);

                    //#endregion

                    //#region Show measurement infos

                    createKeyValueDiv(energyMeterInfosDiv, "measurement",
                                      this.chargy.GetLocalizedMessage("Measurement"),
                                      (measurement.phenomena?.[0] as MeasurementPhenomenon | undefined)?.name ?? measurement.name);

                    createKeyValueDiv(energyMeterInfosDiv, "OBIS",
                                      this.chargy.GetLocalizedMessage("OBIS code"),
                                      (measurement.phenomena?.[0] as MeasurementPhenomenon | undefined)?.obis ?? measurement.obis);

                    //#endregion

                    //#endregion

                    //#region Show charging tariffs...

                    if (chargingSession.chargingTariffs && chargingSession.chargingTariffs.length > 0)
                    {

                        // Should we also test whether the charging periods are valid?

                        const tariffInfosDiv = createDiv(this.detailedInfosDiv, "chargingTariffsInfos");
                                               createDiv(tariffInfosDiv, "headline2",
                                                         this.chargy.GetLocalizedMessage("Charging Tariffs"));

                        const tariffTableDiv       = tariffInfosDiv.appendChild(document.createElement('div'));
                        tariffTableDiv.classList.add("tariffsTable");

                        for (const tariff of chargingSession.chargingTariffs)
                        {

                            if (showChargingTariff(tariffTableDiv,
                                                  tariff,
                                                  this.UILanguage,
                                                  key => this.chargy.GetLocalizedMessage(key)))
                                continue;

                            const chargingPeriodRow    = tariffTableDiv.appendChild(document.createElement('div'));
                            chargingPeriodRow.classList.add("chargingTariffRow");
                            const openTariffDetails = (): void => {
                                this.showChargingTariffDetails(tariff);
                            };
                            chargingPeriodRow.onclick = openTariffDetails;
                            makeKeyboardActivatable(chargingPeriodRow, openTariffDetails);

                            const tariffShortName          = chargingPeriodRow.appendChild(document.createElement('div'));
                            tariffShortName.classList.add("shortName");
                            tariffShortName.textContent  = tariff.shortName && Object.keys(tariff.shortName).length > 0
                                                               ? tariff.shortName[this.UILanguage] ?? tariff["@id"]
                                                               : tariff["@id"];

                            if (tariff.summary && Object.keys(tariff.summary).length > 0)
                            {
                                const tariffSummary        = chargingPeriodRow.appendChild(document.createElement('div'));
                                tariffSummary.classList.add("summary");
                                tariffSummary.innerText  = tariff.summary[this.UILanguage] ?? "";
                            }

                        }

                        const interpretedBETTariffs = chargingSession.chargingTariffs
                                                                     .map(tariff => chargyLib.tryParseOCMFBonnTariffText(tariff["@id"]))
                                                                     .filter(tariff => tariff !== undefined);
                        const interpretedBETTariff  = interpretedBETTariffs.length === 1
                                                          ? interpretedBETTariffs[0]
                                                          : undefined;

                        if (interpretedBETTariff !== undefined)
                        {
                            const costs = calculateBETTariffTotal(interpretedBETTariff, measurement);

                            if (costs !== undefined)
                            {
                                const totalDiv = tariffTableDiv.appendChild(document.createElement('div'));
                                totalDiv.classList.add("betTariffTotal");

                                const totalLabelDiv = totalDiv.appendChild(document.createElement('div'));
                                totalLabelDiv.classList.add("label");
                                totalLabelDiv.textContent = this.chargy.GetLocalizedMessage("BET tariff total price");

                                const totalAmountDiv = totalDiv.appendChild(document.createElement('div'));
                                totalAmountDiv.classList.add("amount");
                                totalAmountDiv.textContent = formatBETEuroAmount(costs.totalPrice, this.UILanguage);
                            }
                        }

                    }

                    //#endregion

                    //#region Show charging periods (when more than one exists)

                    if (chargingSession.chargingPeriods && chargingSession.chargingPeriods.length > 1)
                    {

                        const totalCostsDiv          = createDiv(this.detailedInfosDiv, "chargingPeriodsInfos");
                                                       createDiv(totalCostsDiv, "headline2",
                                                                 this.chargy.GetLocalizedMessage("Charging Periods"));

                        const chargingPeriodsTableDiv  = totalCostsDiv.appendChild(document.createElement('div'));
                        chargingPeriodsTableDiv.classList.add("chargingPeriodsTable");

                        for (let i=0; i<chargingSession.chargingPeriods.length; i++)
                        {

                            const chargingPeriod = chargingSession.chargingPeriods[i];

                            if (chargingPeriod)
                            {

                                const chargingPeriodRow      = chargingPeriodsTableDiv.appendChild(document.createElement('div'));
                                chargingPeriodRow.classList.add("chargingPeriodRow");
                                const openPeriodDetails = (): void => {
                                    this.showChargingPeriodDetails(chargingPeriod);
                                };
                                chargingPeriodRow.onclick = openPeriodDetails;
                                makeKeyboardActivatable(chargingPeriodRow, openPeriodDetails);

                                const startTimestmapDiv        = chargingPeriodRow.appendChild(document.createElement('div'));
                                startTimestmapDiv.classList.add("startTimestamp");
                                startTimestmapDiv.textContent  = chargyLib.formatLocalDateTimeNumeric(chargingPeriod.startTimestamp);

                                const periodMs = chargyLib.parseUTC(chargingPeriod.endTimestamp  ??
                                                                    chargingPeriod.stopTimestamp ??
                                                                    chargingSession.chargingPeriods[i+1]?.startTimestamp ??
                                                                    "").valueOf() -
                                                 chargyLib.parseUTC(chargingPeriod.startTimestamp).valueOf();
                                const periodSeconds = Number.isFinite(periodMs) && periodMs > 0 ? Math.floor(periodMs / 1000) : 0;
                                const periodHours   = Math.floor((periodSeconds % 86400) / 3600);
                                const periodMinutes = Math.floor((periodSeconds % 3600) / 60);
                                const periodSecs    = periodSeconds % 60;

                                const durationDiv              = chargingPeriodRow.appendChild(document.createElement('div'));
                                durationDiv.classList.add("duration");
                                durationDiv.textContent        = `${periodHours}h ${periodMinutes}m ${periodSecs}s`;

                            }

                        }

                    }

                    //#endregion

                    //#region Show charging total costs

                    if (chargingSession.totalCosts)
                    {

                        const totalCostsDiv     = createDiv(this.detailedInfosDiv, "totalCosts");
                                                  createDiv(totalCostsDiv, "headline2",
                                                            this.chargy.GetLocalizedMessage("Total Costs"));

                        const costsTableDiv       = totalCostsDiv.appendChild(document.createElement('div'));
                        costsTableDiv.classList.add("costsTable");

                        if (chargingSession.totalCosts.reservation?.cost != null)
                        {

                            const reservationCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            reservationCostsRow.classList.add("costsRow");

                            const reservationCostsType     = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsType.classList.add("type");
                            reservationCostsType.textContent    = this.chargy.GetLocalizedMessage("Reservation");

                            const reservationCostsAmount   = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsAmount.classList.add("amount");
                            reservationCostsAmount.textContent  = chargingSession.totalCosts.reservation.amount.toString();

                            const reservationCostsUnit     = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsUnit.classList.add("unit");
                            reservationCostsUnit.textContent    = chargingSession.totalCosts.reservation.unit;

                            const reservationCostsCost     = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsCost.classList.add("cost");
                            reservationCostsCost.textContent   = chargingSession.totalCosts.reservation.cost.toString();

                            const reservationCostsCurrency = reservationCostsRow.appendChild(document.createElement('div'));
                            reservationCostsCurrency.classList.add("currency");
                            reservationCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.energy?.cost != null)
                        {

                            const energyCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            energyCostsRow.classList.add("costsRow");

                            const energyCostsType     = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsType.classList.add("type");
                            energyCostsType.textContent    = this.chargy.GetLocalizedMessage("Energy");

                            const energyCostsAmount   = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsAmount.classList.add("amount");
                            energyCostsAmount.textContent  = chargingSession.totalCosts.energy.amount.toString();

                            const energyCostsUnit     = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsUnit.classList.add("unit");
                            energyCostsUnit.textContent    = chargingSession.totalCosts.energy.unit;

                            const energyCostsCost     = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsCost.classList.add("cost");
                            energyCostsCost.textContent   = chargingSession.totalCosts.energy.cost.toString();

                            const energyCostsCurrency = energyCostsRow.appendChild(document.createElement('div'));
                            energyCostsCurrency.classList.add("currency");
                            energyCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.time?.cost != null)
                        {

                            const timeCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            timeCostsRow.classList.add("costsRow");

                            const timeCostsType     = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsType.classList.add("type");
                            timeCostsType.textContent    = this.chargy.GetLocalizedMessage("Time");

                            const timeCostsAmount   = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsAmount.classList.add("amount");
                            timeCostsAmount.textContent  = chargingSession.totalCosts.time.amount.toString();

                            const timeCostsUnit     = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsUnit.classList.add("unit");
                            timeCostsUnit.textContent    = chargingSession.totalCosts.time.unit;

                            const timeCostsCost     = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsCost.classList.add("cost");
                            timeCostsCost.textContent   = chargingSession.totalCosts.time.cost.toString();

                            const timeCostsCurrency = timeCostsRow.appendChild(document.createElement('div'));
                            timeCostsCurrency.classList.add("currency");
                            timeCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.idle?.cost != null)
                        {

                            const idleCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            idleCostsRow.classList.add("costsRow");

                            const idleCostsType     = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsType.classList.add("type");
                            idleCostsType.textContent    = this.chargy.GetLocalizedMessage("Idle");

                            const idleCostsAmount   = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsAmount.classList.add("amount");
                            idleCostsAmount.textContent  = chargingSession.totalCosts.idle.amount.toString();

                            const idleCostsUnit     = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsUnit.classList.add("unit");
                            idleCostsUnit.textContent    = chargingSession.totalCosts.idle.unit;

                            const idleCostsCost     = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsCost.classList.add("cost");
                            idleCostsCost.textContent   = chargingSession.totalCosts.idle.cost.toString();

                            const idleCostsCurrency = idleCostsRow.appendChild(document.createElement('div'));
                            idleCostsCurrency.classList.add("currency");
                            idleCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                        if (chargingSession.totalCosts.flat?.cost != null)
                        {

                            const flatCostsRow      = costsTableDiv.appendChild(document.createElement('div'));
                            flatCostsRow.classList.add("costsRow");

                            const flatCostsType     = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsType.classList.add("type");
                            flatCostsType.textContent    = this.chargy.GetLocalizedMessage("Flat");

                            const flatCostsAmount   = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsAmount.classList.add("amount");

                            const flatCostsUnit     = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsUnit.classList.add("unit");

                            const flatCostsCost     = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsCost.classList.add("cost");
                            flatCostsCost.textContent   = chargingSession.totalCosts.flat.cost.toString();

                            const flatCostsCurrency = flatCostsRow.appendChild(document.createElement('div'));
                            flatCostsCurrency.classList.add("currency");
                            flatCostsCurrency.textContent   = chargingSession.totalCosts.currency;

                        }

                    }

                    //#endregion

                    //#region Show measurement values...

                    const measurementValues     = this.distinctValuesInTimeOrder(measurement.values);

                    if (measurementValues.length > 0)
                    {

                        let   measurementCounter    = 0;
                        let   previousValue         = new Decimal(0);

                        const measurementValuesDiv  = createDiv(this.detailedInfosDiv, "measurementValues");
                                                      createDiv(measurementValuesDiv, "headline2",
                                                                this.chargy.GetLocalizedMessage("Meter Values"));

                        const viewLinksDiv          = measurementValues.length > 2
                                                          ? createDiv(measurementValuesDiv, "measurementValueViews")
                                                          : null;
                        const measurementRowsDiv    = createDiv(measurementValuesDiv, "measurementValueRows");

                        if (viewLinksDiv !== null)
                        {
                            const chartDiv   = createDiv(measurementValuesDiv, "chargingProgressChart");
                            const chartFrame = createDiv(chartDiv,             "chartFrame");

                            this.createMeasurementValuesViewLinks(
                                viewLinksDiv,
                                measurementRowsDiv,
                                chartDiv,
                                chartFrame,
                                measurement
                            );

                        }

                        for (const measurementValue of measurementValues)
                        {

                            measurementCounter++;
                            measurementValue.measurement  = measurement;

                            const measurementValueDiv     = createDiv(measurementRowsDiv, "measurementValue");
                            const openMeasurementDetails  = (): void => {
                                this.showMeasurementCryptoDetails(measurementValue);
                            };
                            measurementValueDiv.onclick   = openMeasurementDetails;
                            makeKeyboardActivatable(measurementValueDiv, openMeasurementDetails);

                            //#region Show the timestamp

                            createDiv(measurementValueDiv, "timestamp",
                                      chargyLib.formatLocalTimeHMS(measurementValue.timestamp) +
                                      this.chargy.GetLocalizedMessage("timeSuffix"));

                            //#endregion

                            //#region Show current energy value

                            let currentValue  = measurementValue.value.times(Math.pow(10, measurementValue.measurement.scale));

                            // Display the energy value differently from its native energy meter representation.
                            // This can be a regulatory requirement based on the calibration law.
                            if (measurementValue.value_displayPrefix != null &&
                                measurementValue.value_displayPrecision != null)
                            {
                                if (measurement.unit === "kWh" || measurement.unit === "KILO_WATT_HOURS")
                                {
                                    switch (measurementValue.value_displayPrefix)
                                    {
                                        case chargyInterfaces.DisplayPrefixes.KILO:
                                            currentValue = new Decimal((currentValue                ).toFixed(measurementValue.value_displayPrecision));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.MEGA:
                                            currentValue = new Decimal((currentValue.div(      1000)).toFixed(measurementValue.value_displayPrecision));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.GIGA:
                                            currentValue = new Decimal((currentValue.div(   1000000)).toFixed(measurementValue.value_displayPrecision));
                                            break;
                                        default:
                                            currentValue = new Decimal((currentValue.times(    1000)).toFixed(measurementValue.value_displayPrecision));
                                    }
                                }
                                else // Wh
                                {
                                    switch (measurementValue.value_displayPrefix)
                                    {
                                        case chargyInterfaces.DisplayPrefixes.KILO:
                                            currentValue = new Decimal((currentValue.div(      1000).toFixed(measurementValue.value_displayPrecision)));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.MEGA:
                                            currentValue = new Decimal((currentValue.div(   1000000).toFixed(measurementValue.value_displayPrecision)));
                                            break;
                                        case chargyInterfaces.DisplayPrefixes.GIGA:
                                            currentValue = new Decimal((currentValue.div(1000000000).toFixed(measurementValue.value_displayPrecision)));
                                            break;
                                        default:
                                            currentValue = new Decimal((currentValue               ).toFixed(measurementValue.value_displayPrecision));
                                    }
                                }
                            }
                            else
                            {
                                //currentValue = new Decimal(currentValue.toFixed(Math.abs(measurementValue.measurement.scale)));
                            }

                            // Show energy value
                            createDiv(measurementValueDiv, "value1",
                                      currentValue.toString());

                            //#endregion

                            //#region Show energy unit (kWh or Wh...)

                            // Display the energy unit differently from its native energy meter representation.
                            // This can be a regulatory requirement based on the calibration law.
                            if (measurementValue.value_displayPrefix != null)
                            {
                                switch (measurementValue.value_displayPrefix)
                                {

                                    case chargyInterfaces.DisplayPrefixes.KILO:
                                        createDiv(measurementValueDiv, "unit1", "kWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.MEGA:
                                        createDiv(measurementValueDiv, "unit1", "MWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.GIGA:
                                        createDiv(measurementValueDiv, "unit1", "GWh");
                                        break;

                                    default:
                                        createDiv(measurementValueDiv, "unit1", "Wh");
                                        break;

                                }
                            }
                            else
                            {
                                switch (measurement.unit)
                                {

                                    case "kWh":
                                    case "KILO_WATT_HOURS":
                                        createDiv(measurementValueDiv, "unit1", "kWh");
                                        break;

                                    // "WATT_HOURS"
                                    default:
                                        createDiv(measurementValueDiv, "unit1", "Wh");
                                        break;

                                }
                            }

                            //#endregion

                            //#region Show energy difference

                            // Difference (will use the same DisplayPrefix like the plain value!)
                            createDiv(measurementValueDiv, "value2",
                                      measurementCounter > 1
                                          ? (currentValue.minus(previousValue).toNumber() >= 0 ? "+" : "") +
                                            (measurementValue.value_displayPrecision != null
                                                 ? parseFloat((currentValue.minus(previousValue)).toFixed(Math.abs(measurementValue.value_displayPrecision)))
                                                 //: parseFloat((currentValue.minus(previousValue)).toFixed(Math.abs(measurementValue.measurement.scale))))
                                                 : parseFloat((currentValue.minus(previousValue)).toString())).toString()
                                           : "0");

                            // Unit
                            if (measurementCounter <= 1)
                                createDiv(measurementValueDiv, "unit2",  "");

                            else if (measurementValue.value_displayPrefix != null)
                            {
                                switch (measurementValue.value_displayPrefix)
                                {

                                    case chargyInterfaces.DisplayPrefixes.GIGA:
                                        createDiv(measurementValueDiv, "unit2", "GWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.MEGA:
                                        createDiv(measurementValueDiv, "unit2", "MWh");
                                        break;

                                    case chargyInterfaces.DisplayPrefixes.KILO:
                                        createDiv(measurementValueDiv, "unit2", "kWh");
                                        break;

                                    default:
                                        createDiv(measurementValueDiv, "unit2",  "Wh");
                                        break;

                                }
                            }
                            else
                            {
                                switch (measurement.unit)
                                {

                                    case "kWh":
                                    case "KILO_WATT_HOURS":
                                        createDiv(measurementValueDiv, "unit1", "kWh");
                                        break;

                                    // "WATT_HOURS"
                                    default:
                                        createDiv(measurementValueDiv, "unit1", "Wh");
                                        break;

                                }
                            }

                            previousValue = currentValue;

                            //#endregion

                            //#region Show signature status

                            const verificationStatusDiv = createDiv(measurementValueDiv, "verificationStatus");
                            setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Invalid signature"));

                            if (measurementValue.result)
                                switch (measurementValue.result.status)
                                {

                                    case chargyInterfaces.VerificationResult.ValidationError:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.getMeasurementValueSignatureStatusText(measurementValue));
                                        break;

                                    case chargyInterfaces.VerificationResult.UnknownCTRFormat:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Unknown charge transparency data format!"));
                                        break;

                                    case chargyInterfaces.VerificationResult.EnergyMeterNotFound:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Energy meter not found"));
                                        break;

                                    case chargyInterfaces.VerificationResult.PublicKeyNotFound:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Public key not found"));
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidPublicKey:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Invalid public key"));
                                        break;


                                    case chargyInterfaces.VerificationResult.InvalidSignature:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Invalid signature"));
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidStartValue:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Invalid start value"));
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidIntermediateValue:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Invalid intermediate value"));
                                        break;

                                    case chargyInterfaces.VerificationResult.InvalidStopValue:
                                        setIconAndText(verificationStatusDiv, "fas fa-times-circle", this.chargy.GetLocalizedMessage("Invalid stop value"));
                                        break;


                                    case chargyInterfaces.VerificationResult.NoOperation:
                                        clearElement(verificationStatusDiv);
                                        createDiv(verificationStatusDiv, "noValidation", this.chargy.GetLocalizedMessage("Meter value"));
                                        break;

                                    case chargyInterfaces.VerificationResult.StartValue:
                                        clearElement(verificationStatusDiv);
                                        createDiv(verificationStatusDiv, "noValidation", this.chargy.GetLocalizedMessage("Start value"));
                                        break;

                                    case chargyInterfaces.VerificationResult.IntermediateValue:
                                        clearElement(verificationStatusDiv);
                                        createDiv(verificationStatusDiv, "noValidation", this.chargy.GetLocalizedMessage("Intermediate value"));
                                        break;

                                    case chargyInterfaces.VerificationResult.StopValue:
                                        clearElement(verificationStatusDiv);
                                        createDiv(verificationStatusDiv, "noValidation", this.chargy.GetLocalizedMessage("End value"));
                                        break;


                                    case chargyInterfaces.VerificationResult.ValidSignature:
                                        setIconAndText(verificationStatusDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("Valid signature"));
                                        break;

                                    case chargyInterfaces.VerificationResult.ValidStartValue:
                                        setIconAndText(verificationStatusDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("Valid start value"));
                                        break;

                                    case chargyInterfaces.VerificationResult.ValidIntermediateValue:
                                        setIconAndText(verificationStatusDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("Valid intermediate value"));
                                        break;

                                    case chargyInterfaces.VerificationResult.ValidStopValue:
                                        setIconAndText(verificationStatusDiv, "fas fa-check-circle", this.chargy.GetLocalizedMessage("Valid stop value"));
                                        break;

                                    default:
                                        break;

                                }

                            //#endregion

                        }

                    }

                    const sessionWarnings = this.getSessionWarnings(chargingSession);

                    if (sessionWarnings.length > 0) {

                        const validationWarningsDiv = createDiv(this.detailedInfosDiv, "sessionValidationWarnings");
                        createDiv(validationWarningsDiv, "headline2",
                                  this.chargy.GetLocalizedMessage("sessionValidationLabel"));

                        const warningRowsDiv = createDiv(validationWarningsDiv, "warningRows");

                        for (const warning of sessionWarnings) {

                            const warningRowDiv = createDiv(warningRowsDiv, "warningRow " + warning.level);
                            createDiv(warningRowDiv, "level", this.chargy.GetLocalizedMessage("warningLevel_" + warning.level));
                            createDiv(warningRowDiv, "text",  this.chargy.GetLocalizedText(warning.message) ?? "");

                        }

                    }

                    //#endregion

                }
            }

        }
        catch (exception)
        {
            this.doGlobalError({
                status:     chargyInterfaces.SessionVerificationResult.InvalidSessionFormat,
                message:    this.chargy.GetMultilanguageText("Unknown or invalid charge transparency record!"),
                exception:  exception,
                certainty:  0
            });
        }

    }

    //#endregion

    //#region showChargingTariffDetails     (measurementValue)

    private showChargingTariffDetails(_measurementValue:  chargyInterfaces.IChargingTariff) : void
    {

        //#region Headline

        const headlineDiv               = this.chargingTariffDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.    querySelector('.error')                   as HTMLDivElement;
        const introDiv                  = headlineDiv.    querySelector('.intro')                   as HTMLDivElement;
        clearElement(errorDiv);
        introDiv.style.display          = "block";

        //#endregion

        //#region Show data and result on overlay

        this.chargingTariffDetailsDiv.style.display = 'block';

        //#endregion

        //#region Footer

        const footerDiv                 = this.chargingTariffDetailsDiv.querySelector('.footer')      as HTMLDivElement;
        const signatureCheckDiv         = footerDiv.      querySelector('.signatureCheck')            as HTMLDivElement;

        clearElement(signatureCheckDiv);

        //#endregion

    }

    //#endregion

    //#region showChargingPeriodDetails     (chargingPeriod)

    private showChargingPeriodDetails(_chargingPeriod:  chargyInterfaces.IChargingPeriod) : void
    {

        //#region Headline

        const headlineDiv               = this.chargingPeriodDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.    querySelector('.error')                   as HTMLDivElement;
        const introDiv                  = headlineDiv.    querySelector('.intro')                   as HTMLDivElement;
        clearElement(errorDiv);
        introDiv.style.display          = "block";

        //#endregion

        //#region Show data and result on overlay

        this.chargingPeriodDetailsDiv.style.display = 'block';

        //#endregion

        //#region Footer

        const footerDiv                 = this.chargingPeriodDetailsDiv.querySelector('.footer')      as HTMLDivElement;
        const signatureCheckDiv         = footerDiv.      querySelector('.signatureCheck')            as HTMLDivElement;

        clearElement(signatureCheckDiv);

        //#endregion

    }

    //#endregion

    //#region showMeasurementCryptoDetails  (measurementValue)

    private showMeasurementCryptoDetails(measurementValue:  chargeTransparencyRecord.IMeasurementValue) : void
    {

        function doError(text: string): void
        {
            setIconAndText(errorDiv, "fas fa-times-circle", text);
            introDiv.style.display      = "none";
        }

        //#region Headline

        const headlineDiv               = this.measurementsDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.                querySelector('.error')     as HTMLDivElement;
        const introDiv                  = headlineDiv.                querySelector('.intro')     as HTMLDivElement;
        clearElement(errorDiv);
        introDiv.style.display          = "block";

        //#endregion

        if (!measurementValue.measurement ||
            !measurementValue.method)
        {
            doError(this.chargy.GetLocalizedMessage("Unknown meter data record format!"));
            return;
        }

        //#region Show data and result on overlay

        this.measurementsDetailsDiv.style.display = 'block';

        const dataDiv                   = this.measurementsDetailsDiv.querySelector('.data')                      as HTMLDivElement;
        const cryptoDataDiv             = dataDiv.                    querySelector('#cryptoData')                as HTMLDivElement;
        const bufferDiv                 = dataDiv.                    querySelector('#buffer .value')             as HTMLDivElement;
        const hashedBufferDiv           = dataDiv.                    querySelector('#hashedBuffer .value')       as HTMLDivElement;
        const publicKeyDiv              = dataDiv.                    querySelector('#publicKey .value')          as HTMLDivElement;
        const signatureExpectedDiv      = dataDiv.                    querySelector('#signatureExpected .value')  as HTMLDivElement;

        const zeroHashPlaceholder       = "0x00000000000000000000000000000000000";
        clearElement(cryptoDataDiv);
        clearElement(bufferDiv);
        setSpanText(hashedBufferDiv,      "error", zeroHashPlaceholder);
        setSpanText(publicKeyDiv,         "error", zeroHashPlaceholder);
        setSpanText(signatureExpectedDiv, "error", zeroHashPlaceholder);

        //#endregion

        //#region Footer

        const footerDiv                 = this.measurementsDetailsDiv.querySelector('.footer')                    as HTMLDivElement;
        const signatureCheckDiv         = footerDiv.                  querySelector('.signatureCheck')            as HTMLDivElement;

        clearElement(signatureCheckDiv);

        //#endregion

        renderMeasurementValueDetails(
            measurementValue,
            {
                errorDiv,
                introDiv,
                infoDiv:                cryptoDataDiv,
                bufferValue:            bufferDiv,
                hashedBufferValue:      hashedBufferDiv,
                publicKeyValue:         publicKeyDiv,
                signatureExpectedValue: signatureExpectedDiv,
                signatureCheckValue:    signatureCheckDiv
            },
            {
                onShowPKIDetails: this.showPKIDetails.bind(this)
            }
        ).
            then(viewError => {
                // renderMeasurementValueDetails returns an Error when the measurement itself could not be rendered.
                if (viewError)
                    doError(viewError.message);
            }).
            catch((exception: unknown) => {
                doError(exception instanceof Error ? exception.message : String(exception));
            });

    }

    //#endregion

    //#region showPKIDetails                (pkiData)

    private showPKIDetails(_pkiData:  unknown) : void
    {

        //#region Headline

        const headlineDiv               = this.pkiDetailsDiv.querySelector('.headline')  as HTMLDivElement;
        const errorDiv                  = headlineDiv.       querySelector('.error')     as HTMLDivElement;
        const introDiv                  = headlineDiv.       querySelector('.intro')     as HTMLDivElement;
        clearElement(errorDiv);
        introDiv.style.display          = "block";

        //#endregion

        //#region Show data and result on overlay

        this.pkiDetailsDiv.style.display = 'block';

        //#endregion

        // measurementValue.method.ViewMeasurement(measurementValue,
        //                                         errorDiv,
        //                                         introDiv,

        //                                         cryptoDataDiv,
        //                                         bufferDiv,
        //                                         hashedBufferDiv,
        //                                         publicKeyDiv,
        //                                         signatureExpectedDiv,

        //                                         signatureCheckDiv);

    }

    //#endregion

}


// Remember to set the application file name for generating the application hash!
// Remember to set Content-Security-Policy for customer support URLs!
// Remember to set Customer Privacy Statement!
// Remember to set Customer Mapbox Access Token and MapId!
// Remember to set the "applicationEdition" in main.cjs

new ChargyApp(
    "https://chargy.charging.cloud/apps/desktop/versions", //"https://raw.githubusercontent.com/OpenChargingCloud/ChargyDesktopApp/master/versions/versions.json",
    true, // Show Feedback Section
    ["support@open.charging.cloud", "?subject=Chargy%20Desktop%20App%20Support"],
    undefined, //["+4993219319101",                  "+49 9321 9319 101"],
    "https://chargy.charging.cloud/desktop/issues"
);
