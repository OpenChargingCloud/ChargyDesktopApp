import { describe, expect, test } from "vitest";

import {
    createCompatibleCurve,
    generateSignatureKeyPair,
    getSignatureSuite
} from "@open-charging-cloud/chargy-gui";

// The about screen verifies the signatures over a published release of this
// application with secp256k1 via @noble/curves through ChargyCore. These tests
// exercise the exact shapes the about screen passes: a SHA-256 hash as a hex
// string, and a DER-encoded signature as hex.
describe("Application signature verification", () => {

    const suite      = getSignatureSuite("ECDSA-secp256k1");
    const keyPair    = generateSignatureKeyPair("ECDSA-secp256k1");
    const publicKey  = Buffer.from(suite.getPublicKey(keyPair.privateKey)).toString("hex");

    // A hash of something, in the shape chargyLib.sha256() returns.
    const hash       = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
    const otherHash  = "60303ae22b998861bce3b28f33eec1be758a213c86c93c076dbe9f558c11c752";

    const signHash = (hashHex: string, privateKey: Uint8Array): string =>
        Buffer.from(
            suite.sign(Buffer.from(hashHex, "hex"), privateKey, { prehashed: true, encoding: "der" })
        ).toString("hex");

    const derHex     = signHash(hash, keyPair.privateKey);
    const verifier   = createCompatibleCurve("secp256k1").keyFromPublic(publicKey, "hex");

    test("accepts a valid DER-encoded secp256k1 signature", () => {

        expect(verifier.verify(hash, derHex)).toBe(true);

    });

    test("refuses a signature over a different hash or from a different key", () => {

        expect(verifier.verify(otherHash, derHex)).toBe(false);

        const otherKey    = generateSignatureKeyPair("ECDSA-secp256k1");
        const otherDerHex = signHash(hash, otherKey.privateKey);

        expect(verifier.verify(hash, otherDerHex)).toBe(false);

    });

    test("verifies a series of independent signatures", () => {

        for (let i = 0; i < 20; i++)
        {

            const pair    = generateSignatureKeyPair("ECDSA-secp256k1");
            const message = i.toString(16).padStart(64, "0");
            const der     = signHash(message, pair.privateKey);

            const valid   = createCompatibleCurve("secp256k1").
                                keyFromPublic(Buffer.from(suite.getPublicKey(pair.privateKey)).toString("hex"), "hex").
                                verify(message, der);

            expect(valid, "signature " + i.toString()).toBe(true);

        }

    });

    test("rejects a public key that is not on the curve, rather than accepting it", () => {

        expect(() => createCompatibleCurve("secp256k1").
                         keyFromPublic("04" + "11".repeat(64), "hex")).toThrow();

    });

});
