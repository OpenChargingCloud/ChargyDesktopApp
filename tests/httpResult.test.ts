import { readFileSync }                 from "node:fs";
import { describe, expect, test }       from "vitest";
import { IsAChargeTransparencyRecord }  from "@open-charging-cloud/chargy-core";
import type { IChargeTransparencyRecord } from "@open-charging-cloud/chargy-core";
import { verifyChargeData }             from "./testHelper";
import { toHttpResult }                 from "../src/ts/httpResult";

describe("HTTP API results", () => {

    // 285 readings. Serialised with every link to parents and verifiers, the
    // result was about 238 MB and the HTTP request ran into its 30 s timeout.
    test("a verified KEBA record travels as data only", async () => {

        const fileName = "KEBA/KEBA_container.xml";
        const result   = await verifyChargeData(
                             fileName,
                             new Uint8Array(readFileSync(new URL("fixtures/" + fileName, import.meta.url)))
                         );

        expect(IsAChargeTransparencyRecord(result)).toBe(true);
        if (!IsAChargeTransparencyRecord(result))
            return;

        const started  = Date.now();
        const http     = toHttpResult(result) as IChargeTransparencyRecord;
        const json     = JSON.stringify(http);

        expect(Date.now() - started).toBeLessThan(5_000);
        expect(json.length).toBeLessThan(2_000_000);
        expect(json).not.toContain("[Circular");

        const session  = http.chargingSessions?.[0];
        const original = result.chargingSessions?.[0];

        expect(session).toBeDefined();
        expect(session).not.toHaveProperty("ctr");
        expect(session).not.toHaveProperty("method");
        expect(session?.verificationResult?.status).toBe(original?.verificationResult?.status);

        const measurement = session?.measurements?.[0];
        expect(measurement).not.toHaveProperty("chargingSession");
        expect(measurement?.values.length).toBe(original?.measurements?.[0]?.values.length);

        const value = measurement?.values[0];
        expect(value).not.toHaveProperty("measurement");
        expect(value).not.toHaveProperty("method");
        expect(value?.result?.status).toBe(original?.measurements?.[0]?.values[0]?.result?.status);

    });

    test("plain values and URL methods pass unchanged", () => {
        expect(toHttpResult({ "@context": "x", method: "GET", n: 1 })).toEqual({ "@context": "x", method: "GET", n: 1 });
        expect(toHttpResult(undefined)).toBeUndefined();
    });

});
