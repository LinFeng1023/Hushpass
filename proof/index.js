import { groth16, curves } from "snarkjs";
import { poseidon8 } from "poseidon-lite/poseidon8";
import verificationKey from "./verification-key.js";

import { isRule, qualifyingNights } from "./rule.js";

const version = "sleep-week-v2";

function checkWeek(minutes) {
    if (!Array.isArray(minutes) || minutes.length !== 7 ||
        [...minutes].some(n => !Number.isInteger(n) || n < 0 || n > 1440)) {
        throw new RangeError("Expected seven whole-minute durations from 0 to 1440.");
    }
}

function fieldInput(hex, name) {
    if (typeof hex !== "string" || !/^[0-9a-f]{32}$/.test(hex)) {
        throw new TypeError(name + " must be 32 lowercase hex digits.");
    }
    return BigInt("0x" + hex);
}

function freshSalt() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

// The issuer signs the public commitment. Keep this random salt private.
export async function commit(minutes, salt) {
    checkWeek(minutes);
    return poseidon8([fieldInput(salt, "Salt"), ...minutes]).toString();
}

async function unpack(base64) {
    const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
}

let assets;
async function loadAssets() {
    const { wasm, zkey } = await import("./proving-assets.js");
    return Promise.all([unpack(wasm), unpack(zkey)]);
}

export async function prove(minutes, challenge, rule, salt = freshSalt()) {
    checkWeek(minutes);
    if (!isRule(rule)) throw new RangeError("Choose 1–7 nights and 1–1440 minutes.");
    if (qualifyingNights(minutes, rule) < rule.minNights) {
        throw new RangeError("This week does not meet the selected rule.");
    }
    const witness = {
        minutes: [...minutes],
        salt: fieldInput(salt, "Salt").toString(),
        challenge: fieldInput(challenge, "Challenge").toString(),
        minNights: rule.minNights,
        minMinutes: rule.minMinutes,
    };
    const [wasm, zkey] = await (assets ??= loadAssets());
    const { proof, publicSignals } = await groth16.fullProve(
        witness, wasm, zkey, undefined, undefined, { singleThread: true }
    );
    return { version, proof, publicSignals };
}

const decimal = x => typeof x === "string" && /^(0|[1-9][0-9]{0,76})$/.test(x);
const tuple = (x, size, predicate) => Array.isArray(x) && x.length === size && [...x].every(predicate);
const members = (x, fields) => x && typeof x === "object" && !Array.isArray(x)
    && Object.keys(x).length === fields.length && fields.every(f => Object.hasOwn(x, f));

function validShape(bundle) {
    if (!members(bundle, ["version", "proof", "publicSignals"]) ||
        bundle.version !== version || !tuple(bundle.publicSignals, 5, decimal)) return false;
    const p = bundle.proof;
    return members(p, ["pi_a", "pi_b", "pi_c", "protocol", "curve"]) &&
        p.protocol === "groth16" && p.curve === "bn128" &&
        tuple(p.pi_a, 3, decimal) && tuple(p.pi_c, 3, decimal) &&
        tuple(p.pi_b, 3, row => tuple(row, 2, decimal));
}

// Only rely on the value after verify() succeeds and the source signature checks.
export function getCommitment(bundle) {
    if (!validShape(bundle)) throw new TypeError("Invalid sleep proof format.");
    return bundle.publicSignals[0];
}

let verifierCurve;
export async function verify(bundle, challenge, rule) {
    try {
        if (!validShape(bundle) || !isRule(rule)) return false;
        const [, , publicChallenge, minNights, minMinutes] = bundle.publicSignals;
        if (publicChallenge !== fieldInput(challenge, "Challenge").toString() ||
            minNights !== String(rule.minNights) ||
            minMinutes !== String(rule.minMinutes)) return false;
        // Reuse one worker pool for all requests, including concurrent first use.
        await (verifierCurve ??= curves.getCurveFromName("bn128"));
        return await groth16.verify(verificationKey, bundle.publicSignals, bundle.proof);
    } catch {
        return false;
    }
}

// Call only after all requests finish, e.g. in Node test teardown.
export async function closeProofWorkers() {
    if (verifierCurve) await (await verifierCurve).terminate();
    verifierCurve = undefined;
}
