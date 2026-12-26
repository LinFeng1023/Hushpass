import { createHash } from 'node:crypto'
import { formatEther, parseEther, ZeroHash } from 'ethers'
import { eventArgs, sandbox } from './runtime.mjs'

function digest(value) {
  if (typeof value !== 'string' || !/^(?:0x)?[0-9a-f]{64}$/i.test(value)) throw new Error('Expected SHA-256 hex')
  return '0x' + value.slice(-64).toLowerCase()
}

function parseEvidence(json, hash) {
  if (json === undefined) return { policy: '', report: '' }
  if (typeof json !== 'string' || json.length > 4096) throw new Error('Invalid evidence')
  const { policy, report, receipt } = JSON.parse(json)
  if (![policy, report].every(s => typeof s === 'string' && s.trim()) ||
      typeof receipt !== 'string' || !/^[0-9a-f]{64}$/.test(receipt) ||
      json !== JSON.stringify({ policy, report, receipt }) ||
      digest(createHash('sha256').update(json).digest('hex')) !== hash) {
    throw new Error('Evidence must contain exactly the committed policy, report and receipt')
  }
  return { policy, report }
}

export async function createCourt(localChain) {
  const { bond, demo, user, agent, close } = localChain ?? (await sandbox())
  const asAgent = bond.connect(agent)
  const asUser = bond.connect(user)
  const latest = new Map()
  const statuses = ['missing', 'posted', 'submitted', 'disputed', 'settled']

  async function get(id, tx, events = []) {
    const key = String(id)
    if (tx) latest.set(key, { txHash: tx.hash, events })
    const b = await bond.read(id)
    const activity = latest.get(key)
    const challenged = b.evidenceHash !== ZeroHash
    return {
      id: String(id), status: statuses[Number(b.state)], chainId: 31337, mode: 'local-demo',
      bondEth: formatEther(b.amount),
      feeEth: formatEther(challenged ? b.fee : await bond.arbitrationCost()),
      agent: b.agent, user: b.user, contract: bond.target, arbitrator: demo.target,
      policyHash: b.policyHash, reportHash: b.reportHash, receipt: b.receipt,
      evidenceHash: b.evidenceHash, deadline: Number(b.deadline),
      disputeId: challenged ? String(b.disputeId) : null,
      evidenceGroup: challenged ? String(await bond.group(id)) : null,
      ruling: challenged && b.state === 4n ? Number(b.ruling) : null,
      agentCreditEth: formatEther(b.agentCredit), userCreditEth: formatEther(b.userCredit),
      txHash: activity?.txHash,
      events: activity?.events ?? [],
    }
  }

  const methods = {
    get: id => get(id),
    async post(policyHash) {
      const tx = await (await asAgent.post(user.address, digest(policyHash), { value: parseEther('0.1') })).wait()
      return get(eventArgs(tx, bond, 'Posted').id, tx)
    },
    async submit(id, reportHash, receipt = ZeroHash) {
      return get(id, await (await asAgent.submit(id, digest(reportHash), digest(receipt))).wait())
    },
    async accept(id) {
      return get(id, await (await asUser.accept(id)).wait())
    },
    async challenge(id, evidenceHash, json) {
      const hash = digest(evidenceHash)
      const { policy, report } = parseEvidence(json, hash)
      const tx = await (await asUser.challenge(id, hash, policy, report, { value: await bond.arbitrationCost() })).wait()
      return get(id, tx)
    },
    async rule(id, ruling) {
      const b = await bond.read(id)
      if (b.state !== 3n || ![0, 1, 2].includes(ruling)) throw new Error('Invalid ruling or no open dispute')
      const receipt = await (await demo.decide(b.disputeId, ruling)).wait()
      const decision = eventArgs(receipt, bond, 'Ruling')
      const settlement = eventArgs(receipt, bond, 'Settled')
      return get(id, receipt, [
        {
          name: 'Ruling',
          txHash: receipt.hash,
          disputeId: String(decision._disputeID),
          ruling: Number(decision._ruling),
        },
        {
          name: 'Settled',
          txHash: receipt.hash,
          bondId: String(settlement.id),
          agentCreditEth: formatEther(settlement.toAgent),
          userCreditEth: formatEther(settlement.toUser),
        },
      ])
    },
    async withdraw(id) {
      const b = await bond.read(id)
      if (b.userCredit === 0n && b.agentCredit === 0n) throw new Error('Nothing to withdraw')
      const key = String(id)
      const events = (latest.get(key)?.events ?? []).filter((event) => event.name === 'Withdrawn')
      for (const [recipient, credit] of [[user.address, b.userCredit], [agent.address, b.agentCredit]]) {
        if (credit === 0n) continue
        const receipt = await (await bond.withdraw(id, recipient)).wait()
        const payout = eventArgs(receipt, bond, 'Withdrawn')
        events.push({
          name: 'Withdrawn',
          txHash: receipt.hash,
          bondId: String(payout.id),
          recipient: payout.recipient,
          amountEth: formatEther(payout.amount),
        })
        latest.set(key, { txHash: receipt.hash, events })
      }
      return get(id)
    },
    async reclaim(id) {
      return get(id, await (await asAgent.reclaim(id)).wait())
    },
    close,
  }

  // Serialize operations sharing the same in-memory signers.
  let tail = Promise.resolve()
  return Object.fromEntries(Object.entries(methods).map(([name, fn]) => [name, (...args) => {
    const result = tail.then(() => fn(...args))
    tail = result.catch(() => {})
    return result
  }]))
}
