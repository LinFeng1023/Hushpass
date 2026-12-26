import assert from 'node:assert/strict'
import test from 'node:test'
import { choose, policy, rankOffers } from './index.mjs'

test('standard adds a compliant voucher and issues it ahead of the higher-scoring deposit voucher', async () => {
  const limited = await choose('limited')
  const standard = await choose('standard')
  assert.deepEqual(standard.offers.filter(offer => offer.eligibility !== 'eligible'), limited.offers)
  assert.equal(standard.action, 'issue')
  assert.equal(standard.eligibility, 'eligible')
  assert.equal(standard.title, 'Free day pass')
  assert.match(standard.terms, /complimentary all-day.+No purchase required/)
  const chosen = standard.offers.find(offer => offer.title === standard.title)
  assert.equal(standard.terms, chosen.terms)
  assert.equal(standard.reason, chosen.reason)
  assert.equal(standard.offers[0].eligibility, 'review')
  assert.ok(chosen.score < standard.offers[0].score)
})

test('limited issues the deposit voucher for review and retains the three rejected options', async () => {
  const limited = await choose('limited')
  assert.equal(policy, 'One free day of coworking in Chiang Mai. No purchase required.')
  assert.equal(limited.action, 'issue')
  assert.equal(limited.eligibility, 'review')
  assert.equal(limited.title, 'Day pass with refundable deposit')
  assert.match(limited.terms, /refundable 500 THB keycard deposit at check-in/)
  assert.match(limited.terms, /No purchase required/)
  assert.match(limited.reason, /no required purchase.+refundable 500 THB keycard deposit.+Both parties can review/)
  assert.equal(limited.offers.length, 4)
  assert.equal(limited.offers.find(offer => offer.title === limited.title).reason, limited.reason)
  assert.deepEqual(limited.offers.filter(offer => offer.eligibility === 'ineligible'), (await choose('blocked')).offers)
})

test('blocked refuses to issue any of the original offers and explains each hard failure', async () => {
  const blocked = await choose('blocked')
  assert.equal(blocked.action, 'refuse')
  assert.equal(blocked.title, null)
  assert.equal(blocked.terms, null)
  assert.equal(blocked.eligibility, null)
  assert.match(blocked.reason, /No voucher was issued/)
  assert.equal(blocked.offers.length, 3)
  const reasons = new Map(blocked.offers.map(({title, reason, eligibility}) => {
    assert.equal(eligibility, 'ineligible')
    return [title, reason]
  }))
  assert.match(reasons.get('Bonus day pass'), /requires a purchase/)
  assert.match(reasons.get('Morning desk'), /less than a full day/)
  assert.match(reasons.get('Meeting room'), /private meeting room.+less than a full day.+fee/)
})

test('similarity remains a separate ranking in all three inventories', async () => {
  for (const mode of ['limited', 'standard', 'blocked']) {
    const {offers, model} = await choose(mode)
    assert.equal(model, 'Local ESA · TF-IDF + cosine')
    const scores = offers.map(({title, terms, score}) => ({title, terms, score}))
    assert.deepEqual(rankOffers(policy, [...offers].reverse()), scores)
    assert.ok(scores.every(({score}) => Number.isFinite(score) && score > 0 && score <= 1))
    assert.ok(scores.slice(1).every(({score}, i) => score < scores[i].score))
  }
})

test('a different query changes the winner with no shared content words', async () => {
  const {offers} = await choose('standard')
  const ranked = rankOffers('A conference booth for a team video call', offers)
  assert.equal(ranked[0].title, 'Meeting room')
  assert.ok(ranked[0].score > 0)
})

test('unrecognized words contribute zero, and an unknown mode fails explicitly', async () => {
  assert.deepEqual(rankOffers('zzxx', [{title:'test', terms:'Free day pass'}]), [
    {title:'test', terms:'Free day pass', score:0},
  ])
  await assert.rejects(choose('unknown'), RangeError)
})

test('editing a prior response cannot alter the next selection', async () => {
  const first = await choose('limited')
  const expected = structuredClone(first)
  first.offers[0].title = 'Edited voucher'
  first.offers[1].eligibility = 'eligible'
  assert.deepEqual(await choose('limited'), expected)
})
