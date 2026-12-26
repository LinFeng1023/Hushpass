import { randomBytes, createHash } from 'node:crypto'
import { choose, policy } from '../agent/index.mjs'
import { check } from '../src/credential.js'

const sha = (s) => createHash('sha256').update(s).digest('hex')
function requireThat(ok, message) {
  if (!ok) throw Object.assign(new Error(message), { status: 400 })
}

// Demo operator owns all local signing accounts. Keep the private control token
// separate from the challenge, which is intentionally public in proof exports.
export function rewards(court) {
  const sessions = new Map()
  return async (route, data) => {
    requireThat(data && typeof data === 'object' && !Array.isArray(data), 'Expected a JSON object.')
    if (route === 'session') {
      const { inventory } = data
      requireThat(
        Object.keys(data).length === 1 && ['limited', 'standard'].includes(inventory),
        'Unknown offer set.',
      )
      const token = randomBytes(24).toString('hex')
      const challenge = randomBytes(16).toString('hex')
      const bond = await court.post('0x' + sha(policy))
      sessions.set(token, { challenge, inventory, bond })
      if (sessions.size > 200) sessions.delete(sessions.keys().next().value)
      return { token, challenge, policy, bond }
    }
    const item = sessions.get(data.token)
    requireThat(item && !item.busy, 'Session unavailable. Start a new demo.')
    const { bond, challenge } = item
    item.busy = true
    try {
      switch (route) {
        case 'claim': {
          requireThat(bond.status === 'posted', 'This challenge was already used.')
          requireThat(data.packet?.challenge === challenge, 'Proof belongs to a different session.')
          const result = await check(data.packet)
          requireThat(result.valid && result.signed, 'A valid proof signed by the demo issuer is required.')
          const receipt = sha(JSON.stringify(data.packet))
          const selection = await choose(item.inventory)
          item.bond = await court.submit(bond.id, '0x' + sha(selection.terms), receipt)
          item.evidence = { policy, report: selection.terms, receipt }
          return { bond: item.bond, selection, evidence: item.evidence }
        }
        case 'accept':
          requireThat(bond.status === 'submitted', 'No pass awaiting review.')
          item.bond = await court.accept(bond.id)
          break
        case 'challenge': {
          requireThat(bond.status === 'submitted', 'No pass awaiting review.')
          const evidence = JSON.stringify(item.evidence)
          item.bond = await court.challenge(bond.id, '0x' + sha(evidence), evidence)
          break
        }
        case 'rule':
          requireThat(
            bond.status === 'disputed' && [0, 1, 2].includes(data.ruling),
            'Invalid ruling or no open dispute.',
          )
          item.bond = await court.rule(bond.id, data.ruling)
          break
        case 'withdraw':
          requireThat(bond.status === 'settled' && !item.withdrawn, 'Already withdrawn or not settled.')
          item.bond = await court.withdraw(bond.id)
          item.withdrawn = true
          break
        default:
          requireThat(false, 'Unknown action.')
      }
      return { bond: item.bond }
    } finally {
      item.busy = false
    }
  }
}
