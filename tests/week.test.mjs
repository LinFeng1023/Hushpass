import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demoDates, fromCSV } from '../src/week.js'
import { DEFAULT_RULE, qualifyingNights } from '../proof/rule.js'
const csv = readFileSync(new URL('../public/week.csv', import.meta.url), 'utf8')

test('unsigned CSV preserves seven consecutive dates and minute threshold', () => {
  const week = fromCSV(csv)
  assert.deepEqual(week.dates, demoDates)
  assert.equal(qualifyingNights(week.minutes, DEFAULT_RULE), 5)
  assert.equal(qualifyingNights([420, 419, 420, 420, 420, 419, 420], DEFAULT_RULE), 5)
  assert.equal(week.credential, undefined)
})
test('CSV rejects invalid units, dates, missing days, duplicates and unreadable inputs', () => {
  for (const text of [
    csv.replace('436', '10999'),
    csv.replace('436', '2.2'),
    csv.replace('2026-12-21', '2026-11-31'),
    csv.replace('2026-12-21', '2026-12-22'),
    csv.replace('date', 'Date Time'),
    csv.split('\n').slice(0, 7).join('\n'),
  ]) {
    assert.throws(() => fromCSV(text))
  }
})
