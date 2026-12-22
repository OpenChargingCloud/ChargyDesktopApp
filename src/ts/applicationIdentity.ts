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
import type { IApplicationArtifact, IApplicationIdentityInput } from '@open-charging-cloud/chargy-gui';

/**
 * What this application says about itself in a verification report.
 *
 * Every field is a claim of this build about this build, and a modified build can copy all
 * of them. The identity is therefore no evidence on its own: it names the release someone
 * else has to obtain independently in order to replay the report. The digests of the files
 * are what a rebuild of that release can be compared with, one by one.
 */

/**
 * A constant of the build, see `CHARGY_COMMIT` in webpack.config.cjs. Where webpack did not
 * run, as in a unit test, it reads as "not stated" rather than as a wrong claim.
 */
declare const __CHARGY_COMMIT__: string | null;

export const buildCommit: string | null =
    typeof __CHARGY_COMMIT__ !== "undefined" ? __CHARGY_COMMIT__ : null;

export interface ApplicationIdentitySources {
    readonly version:     string;
    /** Git commit of the release, or null where the build was not told one. */
    readonly commit:      string | null;
    /** Exact version of the bundled chargy-gui. chargy-core is added by Core itself. */
    readonly guiVersion:  string;
    readonly versions:    { readonly electron?: string; readonly chrome?: string; readonly node?: string };
    readonly platform:    string;
    readonly artifacts:   readonly IApplicationArtifact[];
}

/**
 * A commit as Core accepts it: 40 or 64 lowercase hexadecimal digits. Anything else, such as
 * an abbreviated hash or a tag, becomes null rather than a claim nobody can resolve.
 */
export function normalizeCommit(raw: string | null): string | null {

    const trimmed = raw?.trim().toLowerCase() ?? '';

    return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(trimmed) ? trimmed : null;

}

export function applicationIdentityInput(sources: ApplicationIdentitySources): IApplicationIdentityInput {

    // The engine and the platform matter for a replay. The user agent would say the same and
    // more about the device, so it is not used.
    const runtime = [
        sources.versions.electron !== undefined ? 'Electron ' + sources.versions.electron : null,
        sources.versions.chrome   !== undefined ? 'Chromium ' + sources.versions.chrome   : null,
        sources.versions.node     !== undefined ? 'Node.js '  + sources.versions.node     : null,
        sources.platform
    ].filter(part => part !== null && part !== '').join(', ');

    return {
        application: {
            name:     'ChargyDesktopApp',
            version:  sources.version,
            commit:   normalizeCommit(sources.commit)
        },
        components:   [ { name: '@open-charging-cloud/chargy-gui', version: sources.guiVersion } ],
        artifacts:    [ ...sources.artifacts ],
        runtime:      { kind: 'electron', description: runtime === '' ? null : runtime },
        // An installed application is not served from anywhere.
        origin:       null
    };

}
