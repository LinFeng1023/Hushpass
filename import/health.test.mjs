import assert from 'node:assert/strict'
import test from 'node:test'
import {readAppleHealth} from './health.mjs'

const date = day => '2026-12-' + String(day).padStart(2, '0')
const at = (day, time) => date(day) + ' ' + time + ':00 +0700'
const record = (start, end, stage = 'AsleepCore') => `<Record sourceName="Nimman > 清迈"
  type="HKCategoryTypeIdentifierSleepAnalysis" startDate="${start}" endDate="${end}"
  value="HKCategoryValueSleepAnalysis${stage}"/>`
const night = (day, stage) => record(at(day-1, '23:00'), at(day, '06:00'), stage)
const seven = [2,3,4,5,6,7,8]
const xml = (body, exported = at(20, '13:00')) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
  <!ELEMENT HealthData (ExportDate,Record*)>
  <!ELEMENT Record EMPTY>
]>
<HealthData locale="en_TH">
<ExportDate value="${exported}"/>
${body}
</HealthData>`
const file = content => new File([content], 'export.xml')
const week = seven.map(day => night(day)).join('')

test('reads Apple XML even one byte at a time and ignores unrelated data', async () => {
  const body = [
    '<Record type="HKQuantityTypeIdentifierStepCount" value="10000"/>',
    '<Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAwake"/>',
    '<!-- ' + night(9) + ' -->',
    '<![CDATA[' + night(9) + ']]>',
    ...seven.map((day, i) => night(day, ['Asleep', 'AsleepCore', 'AsleepDeep', 'AsleepREM', 'AsleepUnspecified'][i%5])),
  ].join('\n')
  const bytes = new TextEncoder().encode(xml(body))
  let pos = 0
  const result = await readAppleHealth({stream: () => new ReadableStream({
    pull(controller) {
      if (pos >= bytes.length) controller.close()
      else controller.enqueue(bytes.subarray(pos, ++pos))
    },
  })})
  assert.deepEqual(result, {dates: seven.map(date), minutes: Array(7).fill(420)})
})

test('combines duplicate sources, clips at 18:00 and noon, ignores awake and in-bed', async () => {
  const data = week + [
    record(at(1, '17:00'), at(1, '18:10')),
    record(at(1, '22:00'), at(2, '01:00'), 'AsleepREM'),
    record(at(2, '00:00'), at(2, '05:30'), 'AsleepDeep'),
    record(at(2, '11:45'), at(2, '16:00')),
    record(at(2, '12:45'), at(2, '16:00')),
    record(at(2, '08:45'), at(2, '10:00'), 'Awake'),
    record(at(1, '19:00'), at(2, '07:00'), 'InBed'),
    night(7),
  ].reverse().join('')
  assert.deepEqual((await readAppleHealth(file(xml(data)))).minutes, [505,420,420,420,420,420,420])
})

test('selects the newest complete run without filling gaps or counting an open window', async () => {
  const data = [night(19), night(18), night(16), night(9), week].join('')
  const result = await readAppleHealth(file(xml(data, at(19,'09:00'))))
  assert.deepEqual(result.dates, [3,4,5,6,7,8,9].map(date))
  const early = await readAppleHealth(file(xml(week + night(9), at(9,'11:59'))))
  assert.deepEqual(early.dates, seven.map(date))
  const noon = await readAppleHealth(file(xml(week + night(9), at(9,'12:00'))))
  assert.deepEqual(noon.dates, [3,4,5,6,7,8,9].map(date))
})

test('numeric offsets work across midnight and the New Year, duration floors to whole minutes', async () => {
  const data = [26,27,28,29,30,31].map(day => night(day)).join('')
    + record('2026-12-31 16:00:00 +0000', '2026-12-31 22:59:59 +0000')
  const result = await readAppleHealth(file(xml(data, '2027-01-01 15:15:15 +0700')))
  assert.equal(result.dates.at(-1), '2027-01-01')
  assert.equal(result.minutes.at(-1), 419)
})

test('reports missing or malformed records without including user data', async () => {
  await assert.rejects(readAppleHealth(file(xml(night(2,'InBed')))), /No asleep/)
  await assert.rejects(readAppleHealth(file(xml(week.replace(night(5), night(11))))), /7 consecutive/)
  await assert.rejects(readAppleHealth(file(xml(week + record('missing', at(5,'11:22'))))), /date is invalid/)
  await assert.rejects(readAppleHealth(file(xml(week).split('</HealthData>')[0])), /Incomplete/)
  await assert.rejects(readAppleHealth(new File(['PK'], 'export.zip')), /unzipped/)
  await assert.rejects(readAppleHealth(file('<other/>')), /export.xml/)
})
