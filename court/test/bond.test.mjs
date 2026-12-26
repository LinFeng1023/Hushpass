import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { parseEther, ZeroHash } from 'ethers'
import { createCourt } from '../index.mjs'
import { sandbox, eventArgs } from '../runtime.mjs'

const sha = x => '0x' + createHash('sha256').update(x).digest('hex')
const policy = 'Free full day at a coworking desk. No purchase.'
const report = 'Use “free day” with a "5-day pass".\nจ่าย 500 บาท.'
const receipt = sha('synthetic proof plus nonce').slice(2)
const json = JSON.stringify({ policy, report, receipt })
const postedAmount = parseEther('0.1')
const options = { value: postedAmount }

test('local adapter processes independent bonds and concurrent submissions', async t => {
  const court = await createCourt()
  t.after(court.close)
  const posts = await Promise.all([0, 1, 2, 3].map(() => court.post(sha(policy))))
  assert.equal(new Set(posts.map(p => p.id)).size, 4)
  const submitted = await Promise.all(posts.map(p => court.submit(p.id, sha(report), receipt)))
  for (const s of submitted) {
    assert.equal(s.status, 'submitted')
    assert.equal(s.receipt, '0x' + receipt)
    assert.equal(s.feeEth, '0.001')
    assert.equal(s.bondEth, '0.1')
    assert.equal(s.disputeId, null)
  }
  const accepted = await court.accept(posts[3].id)
  assert.equal(accepted.agentCreditEth, '0.1')
  assert.equal(accepted.ruling, null)
  assert.equal(accepted.evidenceHash, ZeroHash)
  await assert.rejects(court.challenge(accepted.id, sha(json), json))
  const extra = JSON.stringify({ policy, report, receipt, other: 'excluded' })
  await assert.rejects(court.challenge(posts[0].id, sha(extra), extra), /exactly/)
  const groups = new Set()
  for (const [ruling, [agent, user]] of [['0.05', '0.05'], ['0.1', '0.0'], ['0.0', '0.1']].entries()) {
    const { id } = posts[ruling]
    const dispute = await court.challenge(id, sha(json), json)
    assert.equal(dispute.disputeId, String(ruling)) // Includes valid dispute ID zero.
    assert.equal(dispute.evidenceHash, sha(json))
    assert.equal(dispute.userCreditEth, '0.0')
    assert.equal(dispute.agentCreditEth, '0.0')
    groups.add(dispute.evidenceGroup)
    const settlement = await court.rule(id, ruling)
    assert.equal(settlement.ruling, ruling)
    assert.equal(settlement.agentCreditEth, agent)
    assert.equal(settlement.userCreditEth, user)
    const paid = await court.withdraw(id)
    assert.equal(paid.agentCreditEth, '0.0')
    assert.equal(paid.userCreditEth, '0.0')
    assert.deepEqual(await court.get(id), paid)
    assert.match(paid.txHash, /^0x[0-9a-f]{64}$/)
    await assert.rejects(court.withdraw(id), /Nothing/)
  }
  assert.equal(groups.size, 3)
})

test('contract binds the evidence to agent commitments and the fee to the exact quote', async t => {
  const { bond, demo, agent, user, provider, close } = await sandbox()
  t.after(close)
  const seller = bond.connect(agent)
  const buyer = bond.connect(user)
  const id = 1n
  await (await seller.post(user.address, sha(policy), options)).wait()
  await assert.rejects(buyer.submit(id, sha(report), '0x' + receipt))
  await (await seller.submit(id, sha(report), '0x' + receipt)).wait()
  const fee = await bond.arbitrationCost()
  const challenge = (who, amount, data) => who.challenge(id, sha(JSON.stringify(data)),
    data.policy, data.report, { value: amount })
  const data = JSON.parse(json)
  await assert.rejects(buyer.challenge(id, sha(json), "", "", { value: fee }))
  await assert.rejects(challenge(seller, fee, data))
  await assert.rejects(challenge(buyer, fee - 1n, data))
  await assert.rejects(challenge(buyer, fee + 1n, data))
  await assert.rejects(challenge(buyer, fee, { ...data, policy: 'Something else' }))
  await assert.rejects(challenge(buyer, fee, { ...data, report: 'Different voucher' }))
  await assert.rejects(challenge(buyer, fee, { ...data, receipt: 'e'.repeat(64) }))
  const tx = await (await challenge(buyer, fee, data)).wait()
  const request = eventArgs(tx, bond, 'DisputeRequest')
  const evidence = eventArgs(tx, demo, 'Evidence')
  assert.equal(request._externalDisputeID, evidence._externalDisputeID)
  assert.equal(request._arbitrator, demo.target)
  assert.equal(evidence._party, bond.target)
  assert.equal(JSON.parse(evidence._evidence).description, json)
  assert.equal(await provider.getBalance(demo.target), fee)
  assert.equal(await provider.getBalance(bond.target), postedAmount)

  const dispute = request._arbitratorDisputeID
  await assert.rejects(buyer.accept(id))
  await assert.rejects(seller.reclaim(id))
  await assert.rejects(buyer.rule(dispute, 2))
  await assert.rejects(seller.rule(dispute, 1))
  await assert.rejects(demo.decide(dispute, 3))
  await assert.rejects(bond.withdraw(id, user.address))
  await provider.send('evm_increaseTime', [2 * 86400])
  await provider.send('evm_mine', [])
  await assert.rejects(seller.reclaim(id))
  const callback = await (await demo.decide(dispute, 2)).wait()
  assert.equal(eventArgs(callback, bond, 'Ruling')._ruling, 2n)
  await assert.rejects(demo.decide(dispute, 1))
  const before = await provider.getBalance(user.address)
  await (await bond.withdraw(id, user.address)).wait()
  assert.equal(await provider.getBalance(user.address) - before, postedAmount)
  assert.equal(await provider.getBalance(bond.target), 0n)
  await assert.rejects(bond.withdraw(id, user.address))
})

test('only unchallenged offers expire, with 24 hours from submission to challenge', async t => {
  const { bond, agent, user, provider, close } = await sandbox()
  t.after(close)
  const seller = bond.connect(agent)
  await (await seller.post(user.address, sha(policy), options)).wait()
  await (await seller.post(user.address, sha(policy), options)).wait()
  const expiry = (await bond.read(1)).deadline
  await provider.send('evm_setNextBlockTimestamp', [Number(expiry) - 900])
  await (await seller.submit(2, sha(report), '0x' + receipt)).wait()
  assert.equal((await bond.read(2)).deadline, expiry - 900n + 86400n)
  await provider.send('evm_setNextBlockTimestamp', [Number(expiry)])
  await provider.send('evm_mine', [])
  await assert.rejects(seller.submit(1, sha(report), '0x' + receipt))
  await (await seller.reclaim(1)).wait()
  assert.equal((await bond.read(1)).agentCredit, postedAmount)
  await assert.rejects(seller.reclaim(2))
  await provider.send('evm_increaseTime', [86400])
  await provider.send('evm_mine', [])
  await assert.rejects(bond.connect(user).challenge(2, sha(json), policy, report,
    { value: await bond.arbitrationCost() }))
  await (await seller.reclaim(2)).wait()
  assert.equal((await bond.read(2)).agentCredit, postedAmount)
})
