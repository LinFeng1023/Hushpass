import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { rename, writeFile } from 'node:fs/promises'
import sample from '../src/data/sample.json' with { type: 'json' }
import { prove, closeProofWorkers } from '../proof/index.js'
import { check } from '../src/credential.js'
import { DEFAULT_RULE as rule } from '../proof/rule.js'
import { Contract, parseEther } from 'ethers'
import { policy, choose } from '../agent/index.mjs'
import { quote } from './quote.mjs'
import { eventArgs, sandbox } from './runtime.mjs'

const hash = s => '0x' + createHash('sha256').update(s).digest('hex')
const cfg = await quote('sepolia')
console.log('LOCAL FORK of', cfg.name, 'at block', cfg.block, '· no public transactions')
const { bond, agent, user, provider, close } = await sandbox(cfg)
try {
  const core = new Contract(cfg.core, [
    'function disputes(uint256) view returns(uint96 courtId,address arbitrated,uint8 period,bool ruled,uint256)',
  ], provider)
  const posted = await (await bond.connect(agent).post(user.address, hash(policy), { value: parseEther('0.1') })).wait()
  const { id } = eventArgs(posted, bond, 'Posted')
  const challenge = randomBytes(16).toString('hex')
  const bundle = await prove(sample.minutes, challenge, rule, sample.salt)
  const packet = { challenge, bundle, credential: sample.credential }
  const eligibility = await check(packet, { challenge, rule })
  assert.deepEqual(eligibility, { valid: true, signed: true })
  const receipt = hash(JSON.stringify(packet)).slice(2)
  const selection = await choose('limited')
  assert.equal(selection.action, 'issue')
  assert.equal(selection.eligibility, 'review')
  const report = selection.terms
  const terms = JSON.stringify({ policy, report, receipt })
  await (await bond.connect(agent).submit(id, hash(report), '0x' + receipt)).wait()
  const fee = await bond.arbitrationCost()
  assert.equal(fee, parseEther(cfg.feeEth))
  const tx = await (await bond.connect(user).challenge(id, hash(terms), policy, report, { value: fee })).wait()
  const req = eventArgs(tx, bond, 'DisputeRequest')
  const created = eventArgs(tx, cfg.core, 'DisputeCreation')
  const evidence = eventArgs(tx, cfg.evidence, 'Evidence')
  const dispute = await core.disputes(created.disputeId)
  assert.equal(created.arbitrable, bond.target)
  assert.equal(req._arbitrator, cfg.core)
  assert.equal(req._templateId, await bond.templateId())
  assert.equal(req._arbitratorDisputeID, created.disputeId)
  assert.equal(req._externalDisputeID, evidence.group)
  assert.equal(evidence.group, await bond.group(id))
  assert.equal(evidence.party, bond.target)
  assert.equal(JSON.parse(evidence.entry).description, terms)
  assert.equal(dispute.courtId, BigInt(cfg.courtId))
  assert.equal(dispute.arbitrated, bond.target)
  assert.equal(dispute.ruled, false)
  assert.equal(await provider.getBalance(bond.target), parseEther('0.1'))
  const { policyHash, reportHash, evidenceHash } = await bond.read(id)
  assert.equal(policyHash, hash(policy))
  assert.equal(reportHash, hash(report))
  assert.equal(evidenceHash, hash(terms))
  const result = JSON.stringify({
    snapshotVersion: 2,
    eligibility, rule, policyHash, reportHash, evidenceHash,
    voucher: { title: selection.title, eligibility: selection.eligibility, terms: report },
    proofArtifact: { packet, request: { challenge, rule } },
    source: cfg.name, sourceBlock: cfg.block, localChainId: 31337,
    localBond: bond.target, localTransaction: tx.hash, core: cfg.core,
    templateRegistry: cfg.registry, templateId: String(req._templateId),
    courtId: cfg.courtId, feeEth: cfg.feeEth, forkDisputeId: String(created.disputeId),
    evidenceModule: cfg.evidence, evidenceGroup: String(evidence.group), evidence: JSON.parse(evidence.entry),
    result: 'Dispute and evidence verified against forked Kleros V2 contracts. No live case or jury ruling.',
  }, null, 2)
  console.log(result)
  if (process.argv.includes('--save')) {
    const file = new URL('examples/fork.json', import.meta.url)
    const staged = new URL(`examples/.fork-${process.pid}.json`, import.meta.url)
    await writeFile(staged, result + '\n')
    await rename(staged, file)
  }
} finally {
  await closeProofWorkers()
  await close()
}
