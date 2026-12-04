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

import stringify from 'safe-stable-stringify';

// What chargy-core returns is a graph, not a tree: a reading links back to its
// measurement, a measurement to its session, a session to its record, and
// every reading and session to the verifier that checked it ("method"). The
// verifier holds the Chargy instance, and that holds the current record again.
// Serialised as it is, each reading repeats the whole record, so the result of
// a file with a few hundred readings grew to hundreds of megabytes (KEBA:
// 238 MB) and the HTTP request ran into its timeout.
//
// Over HTTP only the data is meant to travel: links back to an ancestor are
// left out (rather than written as "[Circular]"), and so is the verifier.
// chargy-core releases after 0.20.0 no longer enumerate these links at all;
// this keeps the answer small with the older ones too.

// The typings leave out what the implementation documents: with
// circularValue undefined, a property pointing back to an ancestor is omitted.
const stringifyData = stringify.configure({ circularValue: undefined } as unknown as stringify.StringifyOptions);

function withoutVerifier(key: string, value: unknown): unknown
{
    return key === "method" && typeof value === "object" && value !== null
               ? undefined
               : value;
}

/** The data of a chargy-core result, as a plain JSON value. */
export function toHttpResult(result: unknown): unknown
{

    const serialized = stringifyData(result, withoutVerifier);

    return serialized === undefined
               ? undefined
               : JSON.parse(serialized) as unknown;

}
