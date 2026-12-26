import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { rewards } from '../server/service.mjs'
import { createCourt } from '../court/index.mjs'
import { closeProofWorkers, prove } from '../proof/index.js'
import { check } from '../src/credential.js'
import sample from '../src/data/sample.json' with { type: 'json' }

let court, dispatch
before(async () => {
  court = await createCourt()
  dispatch = rewards(court)
})
after(async () => {
  await Promise.all([court?.close(), closeProofWorkers()])
})

const sha = (text) => createHash('sha256').update(text).digest('hex')
const reject = (route, data) => assert.rejects(dispatch(route, data), { status: 400 })

async function signedPacket({ challenge }) {
  const bundle = await prove(sample.minutes, challenge, sample.salt)
  return { challenge, bundle, signature: sample.signature }
}

async function deliver(session, packet) {
  const { token, policy } = session
  const { selection, bond, evidence } = await dispatch('claim', { token, packet })
  const receipt = sha(JSON.stringify(packet))
  assert.equal(bond.id, session.bond.id)
  assert.equal(bond.status, 'submitted')
  assert.equal(bond.policyHash, '0x' + sha(policy))
  assert.equal(bond.reportHash, '0x' + sha(selection.terms))
  assert.equal(bond.receipt, '0x' + receipt)
  assert.deepEqual(evidence, { policy, report: selection.terms, receipt })
  const json = JSON.stringify(evidence)
  for (const value of [
    sample.salt,
    sample.signature,
    JSON.stringify(sample.minutes),
    token,
    packet.challenge,
    ...packet.bundle.publicSignals,
  ]) {
    assert.equal(
      json.includes(value),
      false,
      'Evidence should contain only voucher terms and a receipt digest',
    )
  }
  return { selection, evidence }
}

async function withdraw({ token }) {
  const { bond } = await dispatch('withdraw', { token })
  assert.equal(bond.userCreditEth, '0.0')
  assert.equal(bond.agentCreditEth, '0.0')
  await reject('withdraw', { token })
}

test('invalid or unsigned submissions leave a posted bond available for a signed claim', async () => {
  for (const arg of [
    null,
    [],
    {},
    { inventory: 'invalid' },
    { inventory: 'limited', minutes: sample.minutes },
  ]) {
    await reject('session', arg)
  }
  const session = await dispatch('session', { inventory: 'standard' })
  const { token, challenge } = session
  await reject('claim', { token: challenge })
  await reject('challenge', { token })
  await reject('accept', { token })
  await reject('withdraw', { token })
  const practice = { challenge, bundle: await prove(sample.minutes, challenge), signature: null }
  assert.deepEqual(await check(practice), { valid: true, signed: false })
  await reject('claim', { token, packet: practice })
  await reject('claim', { token, packet: { ...practice, signature: sample.signature } })
  const signed = await signedPacket(session)
  await reject('claim', { token, packet: { ...signed, minutes: sample.minutes } })
  assert.equal((await court.get(session.bond.id)).status, 'posted')

  const { selection } = await deliver(session, signed)
  assert.match(selection.terms, /no purchase required/i)
  await reject('claim', { token, packet: signed })
  await reject('rule', { token, ruling: 2 })
  const { bond } = await dispatch('accept', { token })
  assert.equal(bond.status, 'settled')
  assert.equal(bond.disputeId, null)
  assert.equal(bond.agentCreditEth, bond.bondEth)
  assert.equal(bond.userCreditEth, '0.0')
  await reject('challenge', { token })
  await withdraw(session)
})

test('two sessions keep their own challenges, evidence and decisions when settled in reverse order', async () => {
  const a = await dispatch('session', { inventory: 'limited' })
  const b = await dispatch('session', { inventory: 'standard' })
  assert.notEqual(a.challenge, b.challenge)
  assert.notEqual(a.token, b.token)
  const packet = await signedPacket(a)
  await reject('claim', { token: b.token, packet })
  await reject('claim', { token: b.token, packet: { ...packet, challenge: b.challenge } })
  const first = await deliver(a, packet)
  const second = await deliver(b, await signedPacket(b))
  assert.match(first.selection.terms, /purchase of a five-day pass/i)
  assert.match(second.selection.terms, /no purchase required/i)
  const { bond: left } = await dispatch('challenge', { token: a.token })
  const { bond: right } = await dispatch('challenge', { token: b.token })
  assert.equal(left.evidenceHash, '0x' + sha(JSON.stringify(first.evidence)))
  assert.equal(right.evidenceHash, '0x' + sha(JSON.stringify(second.evidence)))
  assert.notEqual(left.disputeId, right.disputeId)
  assert.notEqual(left.evidenceGroup, right.evidenceGroup)
  await reject('accept', { token: a.token })
  await reject('rule', { token: a.token, ruling: 3 })
  const { bond: agentWins } = await dispatch('rule', { token: b.token, ruling: 1 })
  assert.equal(agentWins.ruling, 1)
  assert.equal(agentWins.agentCreditEth, right.bondEth)
  assert.equal(agentWins.userCreditEth, '0.0')
  assert.equal((await court.get(left.id)).status, 'disputed')
  const { bond: userWins } = await dispatch('rule', { token: a.token, ruling: 2 })
  assert.equal(userWins.ruling, 2)
  assert.equal(userWins.userCreditEth, left.bondEth)
  assert.equal(userWins.agentCreditEth, '0.0')
  await reject('rule', { token: a.token, ruling: 1 })
  await withdraw(a)
  await withdraw(b)
})

test('a refusal splits the bond even for the same limited offer', async () => {
  const session = await dispatch('session', { inventory: 'limited' })
  await deliver(session, await signedPacket(session))
  await dispatch('challenge', { token: session.token })
  const { bond } = await dispatch('rule', { token: session.token, ruling: 0 })
  assert.equal(bond.ruling, 0)
  assert.equal(bond.userCreditEth, '0.05')
  assert.equal(bond.agentCreditEth, '0.05')
  await withdraw(session)
})
