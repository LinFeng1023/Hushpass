import test, { after } from "node:test";
import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { wtns } from "snarkjs";
import { prove, verify, getCommitment, commit, closeProofWorkers } from "../index.js";
import { wasm } from "../proving-assets.js";
import { DEFAULT_RULE as rule } from "../rule.js";

const week = [420, 420, 420, 420, 1440, 0, 419];
const short = [420, 420, 420, 420, 419, 0, 419];
const salt = "a".repeat(32);
const first = "0".repeat(31) + "1";
const second = "f".repeat(32);
after(closeProofWorkers);

test("five qualifying nights, including exact boundaries, match the source commitment", async () => {
    const bundle = JSON.parse(JSON.stringify(await prove(week, first, rule, salt)));
    assert.equal(await verify(bundle, first, rule), true);
    assert.equal(getCommitment(bundle), await commit(week, salt));
    assert.notEqual(getCommitment(bundle), await commit([...week].reverse(), salt));
    assert.notEqual(getCommitment(bundle), await commit(week, second));
    assert.deepEqual(Object.keys(bundle).sort(), ["proof", "publicSignals", "version"]);
    assert.deepEqual(bundle.publicSignals.slice(2), ["1", "5", "420"]);
    assert.ok(!JSON.stringify(bundle).includes(salt));
});

test("self-reported proofs get independent salts", async () => {
    const all = Array(7).fill(420);
    const one = await prove(all, first, rule);
    const two = await prove(all, first, rule);
    assert.notEqual(getCommitment(one), getCommitment(two));
    assert.deepEqual(await Promise.all([verify(one, first, rule), verify(two, first, rule)]), [true, true]);
});

test("verification requires an intact proof and the expected session", async () => {
    const bundle = await prove(week, first, rule, salt);
    assert.equal(await verify(bundle, second, rule), false);
    const changed = structuredClone(bundle);
    changed.publicSignals[2] = BigInt("0x" + second).toString();
    assert.equal(await verify(changed, second, rule), false);

    for (const modify of [
        b => b.publicSignals[0] = "1",
        b => b.publicSignals[1] = "1",
        b => b.publicSignals.push("1"),
        b => b.proof.pi_b[0][0] = "12",
        b => b.proof.pi_c[0] = "invalid",
        b => b.version = "unrecognized",
        b => b.minutes = week,
        b => b.proof.salt = salt,
    ]) {
        const copy = structuredClone(bundle);
        modify(copy);
        assert.equal(await verify(copy, first, rule), false);
    }
    assert.equal(await verify(null, first, rule), false);
    assert.equal(await verify(bundle, "1", rule), false);
});

test("invalid inputs are rejected before any proof is made", async () => {
    for (const bad of [short, [], week.slice(1), [1,...week], Array(7), null,
        ...[-1,1441,1.1,"420",NaN,undefined].map(n => [...week.slice(0,6), n])]) {
        await assert.rejects(prove(bad, first, rule), RangeError);
    }
    for (const bad of ["", "A".repeat(32), "x".repeat(32), "1".repeat(33), 100]) {
        await assert.rejects(prove(week, bad, rule), TypeError);
        await assert.rejects(commit(week, bad), TypeError);
    }
});

test("compiled circuit enforces the rule and duration bounds without the JS precheck", async (t) => {
    const raw = gunzipSync(Buffer.from(wasm, "base64"));
    const calculate = (minutes, selected = rule) => wtns.calculate(
        { minutes, challenge: 1, salt: 2, ...selected }, raw, {type:"mem"},
    );
    await calculate(week);
    // Circom logs these expected assertion failures before it throws.
    t.mock.method(console, "error", () => {});
    for (const selected of [
        {minNights: 0, minMinutes: 420}, {minNights: 8, minMinutes: 420},
        {minNights: 5, minMinutes: 0}, {minNights: 5, minMinutes: 1441},
    ]) {
        await assert.rejects(calculate(week, selected), /Assert Failed|Error in template/);
    }
    for (const input of [short, [...week.slice(0, 6), 1441], [...week.slice(0, 6), -1]]) {
        await assert.rejects(calculate(input), /Assert Failed|Error in template/);
    }
});

test("one commitment, independent public rules, and fresh proofs", async () => {
    const other = { minNights: 6, minMinutes: 419 };
    const bundle = await prove(week, first, rule, salt);
    const replacement = await prove(week, first, other, salt);
    assert.equal(await verify(bundle, first, other), false);
    assert.equal(await verify(replacement, first, other), true);
    assert.equal(getCommitment(bundle), getCommitment(replacement));
    const relabelled = structuredClone(bundle);
    relabelled.publicSignals.splice(3, 2, "6", "419");
    assert.equal(await verify(relabelled, first, other), false);
    await assert.rejects(prove(week, first, {minNights: 7, minMinutes: 420}), RangeError);
    await assert.rejects(prove(week, first, {minNights: "5", minMinutes: 420}), RangeError);
    const lower = await prove(week, first, {minNights: 1, minMinutes: 1}, salt);
    const upper = await prove(week, first, {minNights: 1, minMinutes: 1440}, salt);
    assert.equal(await verify(lower, first, {minNights: 1, minMinutes: 1}), true);
    assert.equal(await verify(upper, first, {minNights: 1, minMinutes: 1440}), true);
});
