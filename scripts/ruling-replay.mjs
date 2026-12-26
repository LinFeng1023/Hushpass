import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createCourt } from '../court/index.mjs'
import { eventArgs, sandbox } from '../court/runtime.mjs'
import { closeProofWorkers, prove } from '../proof/index.js'
import { DEFAULT_RULE } from '../proof/rule.js'
import { rewards } from '../server/service.mjs'
import sample from '../src/data/sample.json' with { type: 'json' }

const requireFromCourt = createRequire(new URL('../court/package.json', import.meta.url))
const { formatEther } = requireFromCourt('ethers')

const args = process.argv.slice(2)
if (args.length > 1 || (args.length === 1 && args[0] !== '--save')) {
  console.error('Usage: node scripts/ruling-replay.mjs [--save]')
  process.exit(2)
}

const chain = await sandbox()
const court = await createCourt(chain)
const dispatch = rewards(court)
const outcomes = []
const readBalances = async () => {
  const [participant, agent, escrow] = await Promise.all([
    chain.provider.getBalance(chain.user.address),
    chain.provider.getBalance(chain.agent.address),
    chain.provider.getBalance(chain.bond.target),
  ])
  return { participant, agent, escrow }
}

try {
  for (const [ruling, winner] of [[2, 'participant'], [1, 'agent']]) {
    const session = await dispatch('session', { inventory: 'limited', rule: DEFAULT_RULE })
    const { token, challenge, rule } = session
    const bundle = await prove(sample.minutes, challenge, rule, sample.salt)
    const packet = { challenge, bundle, credential: sample.credential }
    const offer = await dispatch('claim', { token, packet })
    assert.equal(offer.selection.eligibility, 'review')
    assert.match(offer.selection.terms, /refundable 500 THB keycard deposit/)
    const { bond: challenged } = await dispatch('challenge', { token })
    assert.equal(challenged.status, 'disputed')
    assert.equal(challenged.userCreditEth, '0.0')
    assert.equal(challenged.agentCreditEth, '0.0')

    const { bond: settled } = await dispatch('rule', { token, ruling })
    const returnToParticipant = winner === 'participant'
    assert.equal(settled.ruling, ruling)
    assert.equal(settled.userCreditEth, returnToParticipant ? '0.1' : '0.0')
    assert.equal(settled.agentCreditEth, returnToParticipant ? '0.0' : '0.1')
    const rulingReceipt = await chain.provider.getTransactionReceipt(settled.txHash)
    assert.equal(eventArgs(rulingReceipt, chain.bond, 'Ruling')._ruling, BigInt(ruling))
    const credit = eventArgs(rulingReceipt, chain.bond, 'Settled')
    assert.equal(formatEther(credit.toUser), settled.userCreditEth)
    assert.equal(formatEther(credit.toAgent), settled.agentCreditEth)
    const otherRuling = ruling === 2 ? 1 : 2
    await assert.rejects(dispatch('rule', { token, ruling: otherRuling }), { status: 400 })
    await assert.rejects(chain.demo.decide.staticCall(challenged.disputeId, otherRuling), /Invalid ruling/)

    const before = await readBalances()
    const { bond: paid } = await dispatch('withdraw', { token })
    const after = await readBalances()
    const delta = Object.fromEntries(Object.keys(before).map((party) => [party, formatEther(after[party] - before[party])]))
    assert.deepEqual(delta, {
      participant: returnToParticipant ? '0.1' : '0.0',
      agent: returnToParticipant ? '0.0' : '0.1',
      escrow: '-0.1',
    })
    assert.equal(paid.userCreditEth, '0.0')
    assert.equal(paid.agentCreditEth, '0.0')
    assert.equal(paid.events.length, 1)
    const [withdrawal] = paid.events
    const withdrawalReceipt = await chain.provider.getTransactionReceipt(withdrawal.txHash)
    const onChain = eventArgs(withdrawalReceipt, chain.bond, 'Withdrawn')
    assert.equal(onChain.recipient, returnToParticipant ? chain.user.address : chain.agent.address)
    assert.equal(onChain.recipient, withdrawal.recipient)
    assert.equal(formatEther(onChain.amount), '0.1')
    await assert.rejects(dispatch('withdraw', { token }), { status: 400 })
    outcomes.push({
      caseId: challenged.disputeId,
      bondId: challenged.id,
      voucherTerms: offer.selection.terms,
      ruling,
      beneficiary: winner,
      rulingTransaction: settled.txHash,
      creditEvents: settled.events,
      withdrawal,
      balanceDeltaEth: delta,
      repeatRulingRejectedBy: ['rewards-service', 'local-contract'],
      repeatWithdrawalRejected: true,
    })
  }
  const [first, second] = outcomes
  assert.notEqual(first.caseId, second.caseId)
  assert.notEqual(first.bondId, second.bondId)
  assert.notEqual(first.rulingTransaction, second.rulingTransaction)
  assert.notEqual(first.withdrawal.txHash, second.withdrawal.txHash)
  assert.equal(first.voucherTerms, second.voucherTerms)
  const report = JSON.stringify({ mode: 'Separate simulated disputes on a local EVM', chainId: 31337, outcomes }, null, 2) + '\n'
  if (args[0] === '--save') {
    const output = new URL('../submission/', import.meta.url)
    await mkdir(output, { recursive: true })
    await writeFile(new URL('Hushpass-v2-local-rulings.json', output), report)
  }
  process.stdout.write(report)
} finally {
  await Promise.all([closeProofWorkers(), court.close()])
}
