import assert from 'node:assert/strict'
import { createHash, createPublicKey, verify as verifySignature } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import verificationKey from '../proof/verification-key.js'
import issuer from '../src/data/issuer.json' with { type: 'json' }

const requireFromProof = createRequire(new URL('../proof/package.json', import.meta.url))
const { curves, groth16 } = requireFromProof('snarkjs')
const publicKey = createPublicKey({ key: issuer, format: 'jwk' })
const sourceName = 'Hushpass demo sleep recorder'
const load = async file => JSON.parse(await readFile(file, 'utf8'))
const sha256 = value => createHash('sha256').update(value).digest('hex')
const exactKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
const integerIn = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
const isoDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
let curve

function sourceSigned(commitment, credential) {
  if (!exactKeys(credential, ['source', 'weekStart', 'weekEnd', 'signature'])) return false
  const { source, weekStart, weekEnd, signature } = credential
  if (source !== sourceName || !isoDay(weekStart) || !isoDay(weekEnd)
    || Date.parse(weekEnd) - Date.parse(weekStart) !== 6 * 86_400_000
    || typeof signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false
  const message = Buffer.from(JSON.stringify(['Hushpass sleep record v2', commitment, source, weekStart, weekEnd]))
  return verifySignature(null, message, publicKey, Buffer.from(signature, 'base64'))
}

async function check(packet, expectedRequest) {
  const { challenge, rule } = expectedRequest ?? {}
  const { minNights, minMinutes } = rule ?? {}
  const fail = reason => ({ proofValid: false, signatureValid: false, award: false, reason })
  if (!exactKeys(expectedRequest, ['challenge', 'rule']) || !exactKeys(rule, ['minNights', 'minMinutes'])
    || typeof challenge !== 'string' || !/^[0-9a-f]{32}$/.test(challenge)
    || !integerIn(minNights, 1, 7) || !integerIn(minMinutes, 1, 1440)) return fail('Invalid expected request')
  if (!exactKeys(packet, ['challenge', 'bundle', 'credential'])) return fail('Invalid proof packet')
  if (packet.challenge !== challenge) return fail('Packet challenge differs from the expected request')

  const { version, publicSignals, proof } = packet.bundle ?? {}
  if (!exactKeys(packet.bundle, ['version', 'publicSignals', 'proof']) || version !== 'sleep-week-v2' || !Array.isArray(publicSignals) || publicSignals.length !== 5
    || !publicSignals.every(value => typeof value === 'string' && /^(0|[1-9][0-9]{0,76})$/.test(value))
    || !exactKeys(proof, ['pi_a', 'pi_b', 'pi_c', 'protocol', 'curve'])
    || proof.protocol !== 'groth16' || proof?.curve !== 'bn128') return fail('Invalid proof packet')
  const [commitment, sessionTag, publicChallenge, publicNights, publicMinutes] = publicSignals
  if (publicChallenge !== BigInt(`0x${challenge}`).toString()) return fail('Proof challenge differs from the expected request')
  if (publicNights !== String(minNights) || publicMinutes !== String(minMinutes)) return fail('Proof rule differs from the expected request')
  try {
    curve ??= await curves.getCurveFromName(verificationKey.curve)
    if (!(await groth16.verify(verificationKey, publicSignals, proof))) return fail('Groth16 verification failed')
  } catch {
    return fail('Groth16 verification failed')
  }

  const signatureValid = sourceSigned(commitment, packet.credential)
  return {
    proofValid: true,
    signatureValid,
    award: signatureValid,
    reason: signatureValid ? 'Proof matches the request and the demo issuer signed the record' : 'Valid proof without a recognized record signature',
    publicSignals: { commitment, sessionTag, challenge: publicChallenge, minNights, minMinutes },
    credential: signatureValid ? packet.credential : null,
  }
}

async function demo() {
  const fixture = file => new URL(`../submission/${file}.json`, import.meta.url)
  const examples = [
    ['signed-example', { minNights: 5, minMinutes: 420 }],
    ['signed-example-six-nights', { minNights: 6, minMinutes: 360 }],
  ]
  const observed = []
  for (const [file, rule] of examples) {
    const [packet, request] = await Promise.all([load(fixture(file)), load(fixture(`${file}-request`))])
    assert.deepEqual(request.rule, rule)
    const result = await check(packet, request)
    assert.equal(result.award, true, result.reason)
    console.log(`PASS · At least ${rule.minNights} of seven nights at ${rule.minMinutes / 60} hours or more · signed proof eligible`)
    console.log('Public signals:', JSON.stringify(result.publicSignals))
    observed.push({ packet, request, result })
  }

  const [first, second] = observed
  const otherChallenge = second.request.challenge
  assert.notEqual(otherChallenge, first.request.challenge)
  for (const [label, packet, expectedRequest, reason, proofValid] of [
    ['Wrong night count with the original challenge', first.packet, { ...first.request, rule: { ...first.request.rule, minNights: 6 } }, 'Proof rule differs', false],
    ['Wrong threshold with the original challenge', first.packet, { ...first.request, rule: { ...first.request.rule, minMinutes: 360 } }, 'Proof rule differs', false],
    ['Changed expected challenge', first.packet, { ...first.request, challenge: otherChallenge }, 'Packet challenge differs', false],
    ['Changed expected challenge and packet label with the original proof', { ...first.packet, challenge: otherChallenge }, { ...first.request, challenge: otherChallenge }, 'Proof challenge differs', false],
    ['Changed signed week', { ...first.packet, credential: { ...first.packet.credential, weekStart: '2026-12-18', weekEnd: '2026-12-24' } }, first.request, 'without a recognized record signature', true],
    ['Unsigned packet', { ...first.packet, credential: null }, first.request, 'without a recognized record signature', true],
  ]) {
    const result = await check(packet, expectedRequest)
    assert.equal(result.proofValid, proofValid)
    assert.equal(result.signatureValid, false)
    assert.equal(result.award, false)
    assert.ok(result.reason.includes(reason), result.reason)
    console.log(`PASS · ${label} · ineligible`)
  }

  const { commitment, sessionTag } = first.result.publicSignals
  assert.equal(commitment, second.result.publicSignals.commitment)
  assert.notEqual(sessionTag, second.result.publicSignals.sessionTag)
  assert.deepEqual(first.result.credential, second.result.credential)
  const { source, weekStart, weekEnd } = first.result.credential
  console.log(`Both proofs reuse the same commitment and signature for ${weekStart} through ${weekEnd}, signed by ${source}.`)
  console.log('The shared commitment links the two proofs. The credentials contain a source label, week dates and signature.')
  console.log('The verifier cannot determine signing time or the participant’s identity from either packet.')
}

async function checkForkSnapshot(file) {
  const snapshot = await load(file)
  assert.equal(snapshot.snapshotVersion, 2, 'Expected a v2 fork snapshot')
  const { packet, request } = snapshot.proofArtifact
  const verdict = await check(packet, request)
  assert.equal(verdict.award, true, verdict.reason)
  assert.deepEqual(snapshot.eligibility, { valid: true, signed: true })
  assert.deepEqual(snapshot.rule, request.rule)
  assert.equal(snapshot.localChainId, 31337)
  assert.equal(snapshot.voucher.eligibility, 'review')
  assert.match(snapshot.voucher.terms, /refundable 500 THB keycard deposit/)

  const description = snapshot.evidence.description
  const evidence = JSON.parse(description)
  assert.deepEqual(Object.keys(evidence).sort(), ['policy', 'receipt', 'report'])
  assert.equal(evidence.report, snapshot.voucher.terms)
  assert.equal(evidence.receipt, sha256(JSON.stringify(packet)))
  assert.equal(snapshot.policyHash, '0x' + sha256(evidence.policy))
  assert.equal(snapshot.reportHash, '0x' + sha256(evidence.report))
  assert.equal(snapshot.evidenceHash, '0x' + sha256(description))
  console.log(`PASS · Signed proof and refundable voucher match the evidence and receipt recorded at source block ${snapshot.sourceBlock}.`)
}

const args = process.argv.slice(2)
try {
  if (args.length === 1 && args[0] === '--demo') {
    await demo()
  } else if (args[0] === '--fork' && args.length <= 2) {
    await checkForkSnapshot(args[1] ?? new URL('../court/examples/fork.json', import.meta.url))
  } else if (args.length === 2) {
    const result = await check(...await Promise.all(args.map(load)))
    console.log(JSON.stringify(result, null, 2))
    if (!result.award) process.exitCode = 1
  } else {
    console.error('Usage: node audit/verify.mjs --demo | --fork [snapshot.json] | <packet.json> <expected-request.json>')
    process.exitCode = 2
  }
} finally {
  await curve?.terminate()
}
