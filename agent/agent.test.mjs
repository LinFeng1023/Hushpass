import assert from 'node:assert/strict'
import test from 'node:test'
import { choose, policy, rankOffers } from './index.mjs'

test('standard adds one candidate to the exact same ranked inventory', async () => {
  const limited = await choose('limited')
  const standard = await choose('standard')
  assert.deepEqual(standard.offers.slice(1), limited.offers)
  assert.equal(standard.title, 'Free day pass')
  assert.match(standard.terms, /No purchase required/)
  assert.equal(limited.title, 'Bonus day pass')
  assert.match(limited.terms, /purchase of a five-day pass/)
})

test('top score wins even if inventory is reversed', async () => {
  for (const mode of ['limited', 'standard']) {
    const {title, terms, offers} = await choose(mode)
    assert.deepEqual(rankOffers(policy, [...offers].reverse()), offers)
    assert.equal(title, offers[0].title)
    assert.equal(terms, offers[0].terms)
    assert.ok(offers.every(({score}) => Number.isFinite(score) && score > 0 && score <= 1))
    assert.ok(offers.slice(1).every(({score}, i) => score < offers[i].score))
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
  first.offers[0].title = 'Different title'
  assert.equal((await choose('limited')).offers[0].title, first.title)
})
