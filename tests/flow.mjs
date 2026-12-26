// Requires a running Hushpass service. Run npm run e2e after npm run demo.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ALTERNATE_RULE, DEFAULT_RULE } from '../proof/rule.js'
const site = 'http://127.0.0.1:' + (process.env.PORT || 4173)
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(8000)
  const errors = [],
    external = [],
    posts = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (url.protocol.startsWith('http') && url.origin !== site) external.push(r.url())
    if (r.method() === 'POST') posts.push([url.pathname, r.postDataJSON()])
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor()
  const fit = async () =>
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  const inFrame = async (name) => {
    const box = await page.getByRole('button', { name, exact: true }).boundingBox()
    const { width, height } = page.viewportSize()
    assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
      name + ' should fit the projector viewport')
  }
  await page.goto(site)
  await page.evaluate(() => document.fonts.ready)
  await fit()
  await inFrame('Generate proof')
  await page.getByRole('spinbutton', { name: 'Minimum nights' }).fill('7')
  await see('This record cannot answer this rule. Nothing will be sent.')
  assert(await page.getByRole('button', { name: 'Generate proof' }).isDisabled())
  assert.equal(posts.length, 0)
  await click('5 nights × 7h')
  await click('Generate proof')
  await see('Review your proof')
  await click('Verify proof')
  await click('Verify locally')
  await see('Proof verified')
  await inFrame('Try another rule')
  await click('Try another rule')
  await see('Proof rejected for this request')
  assert.equal(posts.length, 1)
  await click('Restore original request')
  await see('Proof verified')
  await click('Try a different challenge')
  await see('Proof rejected for this request')
  await inFrame('Back to rewards')
  await click('Back to rewards')
  await click('Share proof & claim')
  await see('Review your pass')
  const [session, claim] = posts
  assert.deepEqual(session, ['/api/session', { inventory: 'limited', rule: DEFAULT_RULE }])
  assert.equal(claim[0], '/api/claim')
  assert.deepEqual(Object.keys(claim[1].packet).sort(), ['bundle', 'challenge', 'credential'])
  assert(!JSON.stringify(claim).includes('436,392'))
  await see('Review required · refundable deposit')
  await inFrame('Inspect evidence')
  await click('Inspect evidence')
  await see('Proof receipt hash')
  await page.getByText('See or export evidence JSON').click()
  const evidence = JSON.parse(await page.locator('dialog pre').innerText())
  assert.deepEqual(Object.keys(evidence), ['policy', 'report', 'receipt'])
  await click('Close')
  async function settleDispute(choice, winner, expectedLabel) {
    await click('Challenge offer')
    await see('Decide the dispute')
    const previews = page.getByRole('group', { name: 'Ruling previews' })
    assert.match(await previews.getByRole('region', { name: 'Promise unmet' }).innerText(), /Participant receives\s+0.1 ETH\s+Agent receives 0 ETH/)
    assert.match(await previews.getByRole('region', { name: 'Promise met' }).innerText(), /Agent receives\s+0.1 ETH\s+Participant receives 0 ETH/)
    await inFrame('Rule for participant')
    await inFrame('Rule for agent')
    const beforeRuling = posts.filter(([route]) => route === '/api/rule').length
    await click(choice)
    await see(expectedLabel)
    const credit = page.getByRole('group', { name: 'On-chain bond credits' })
    assert.match(await credit.innerText(), winner === 'participant' ? /Participant\s+0.1 ETH/ : /Agent\s+0.1 ETH/)
    assert.equal(posts.filter(([route]) => route === '/api/rule').length, beforeRuling + 1)
    assert.equal(await page.getByRole('button', { name: 'Rule for participant' }).count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Rule for agent' }).count(), 0)
    await inFrame('Withdraw bond')
    await click('Withdraw bond')
    await see('Transfer confirmed')
    const transfer = page.getByRole('group', { name: 'Confirmed bond transfers' })
    const actor = winner === 'participant' ? 'Participant' : 'Agent'
    assert.equal((await transfer.innerText()).trim().replace(/\s+/g, ' '), actor + ' 0.1 ETH')
    await click('View local transactions')
    await see('Withdrawn · 0.1 ETH to ' + winner)
    const history = JSON.parse(await page.getByRole('dialog', { name: 'Local transactions' }).locator('pre').innerText())
    const record = history.at(-1)
    assert.equal(record.events.length, 1)
    assert.equal(record.events[0].name, 'Withdrawn')
    assert.equal(record.events[0].recipient, winner === 'participant' ? record.user : record.agent)
    assert.match(record.events[0].txHash, /^0x[0-9a-f]{64}$/)
    await click('Close')
    return record
  }
  const participant = await settleDispute('Rule for participant', 'participant', 'Participant wins')
  await inFrame('Kleros integration')
  await click('Kleros integration')
  await page.getByRole('dialog', { name: 'Kleros V2 integration' }).waitFor()
  await click('Close')
  await click('New demo')
  await page.setViewportSize({ width: 1024, height: 576 })
  await click('Generate proof')
  await click('Share proof & claim')
  const agent = await settleDispute('Rule for agent', 'agent', 'Agent wins')
  assert.notEqual(agent.disputeId, participant.disputeId)
  assert.notEqual(agent.txHash, participant.txHash)
  await inFrame('Kleros integration')
  await click('New demo')
  await page.setViewportSize({ width: 1280, height: 720 })
  const beforeBlocked = posts.length
  await click('Demo settings')
  await page.getByText('No eligible vouchers').click()
  await click('See why no voucher can be issued')
  assert.match(await page.getByRole('dialog', { name: 'Agent decision' }).innerText(), /requires a purchase/i)
  await click('Close')
  assert.equal(posts.length, beforeBlocked)
  await click('Demo settings')
  await page.getByText('Full inventory').click()
  await click('6 nights × 6h')
  await click('Generate proof')
  await click('Share proof & claim')
  await see('Free day pass')
  const second = posts.findLast(([route]) => route === '/api/claim')[1].packet
  assert.deepEqual(second.credential, claim[1].packet.credential)
  assert.equal(second.bundle.publicSignals[0], claim[1].packet.bundle.publicSignals[0])
  assert.deepEqual(second.bundle.publicSignals.slice(3), [String(ALTERNATE_RULE.minNights), String(ALTERNATE_RULE.minMinutes)])
  await click('Accept pass')
  await see('Pass accepted')
  await click('Withdraw bond')
  await see('Transfer confirmed')
  await click('New demo')
  console.log('Verified both public rules and rejected mismatched rule and challenge. Blocked offers made no POST. Both ruling paths show only their actual local payout.')
  const initial = posts.length
  const requestFile = new URL('../submission/signed-example-six-nights-request.json', import.meta.url)
  const independent = JSON.parse(readFileSync(requestFile))
  await click('Import request')
  await page.getByRole('dialog', { name: 'Import verifier request' })
    .locator('input[type=file]').setInputFiles(fileURLToPath(requestFile))
  await click('Review this request')
  await click('Generate proof')
  await see('Your private proof')
  const exportEvent = page.waitForEvent('download')
  await click('Export for verifier')
  const direct = JSON.parse(readFileSync(await (await exportEvent).path()))
  assert.deepEqual(direct.credential, second.credential)
  assert.equal(direct.challenge, independent.challenge)
  assert.equal(posts.length, initial)
  await click('Start over')
  await page.setViewportSize({ width: 375, height: 812 })
  await fit()
  await click('5 nights × 7h')
  await click('Edit nights')
  await page.getByRole('dialog', { name: 'Edit sleep duration' }).getByRole('spinbutton').first().fill('315')
  await click('Save week')
  await see('This record cannot answer this rule. Nothing will be sent.')
  assert(await page.getByRole('button', { name: 'Generate practice proof' }).isDisabled())
  await click('Import data')
  await page
    .locator('dialog input[type=file]')
    .setInputFiles(fileURLToPath(new URL('../public/week.csv', import.meta.url)))
  await see('CSV import')
  await click('Generate practice proof')
  await see('Your private proof')
  await fit()
  const download = page.waitForEvent('download')
  await click('Export proof')
  const proof = await (await download).path()
  const packet = JSON.parse(readFileSync(proof, 'utf8'))
  assert.equal(packet.credential, null)
  await click('Open verifier')
  await page.locator('input[type=file]').setInputFiles(proof)
  await click('Verify locally')
  await see('Proof verified')
  assert.match(await page.getByRole('status').innerText(), /No verified issuer signature/ )
  await fit()
  await click('Back to rewards')
  await click('Start over')
  await click('Import data')
  const xml =
    '<HealthData><ExportDate value="2026-12-27 16:00:00 +0700"/>' +
    Array.from(
      { length: 7 },
      (_, i) =>
        '<Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-12-' +
        (18 + i) +
        ' 23:00:00 +0700" endDate="2026-12-' +
        (19 + i) +
        ' 06:30:00 +0700"/>',
    ).join('') +
    '</HealthData>'
  await page
    .locator('dialog input[type=file]')
    .setInputFiles({ name: 'export.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) })
  await see('Apple Health')
  await see('7h 30m')
  await click('Generate practice proof')
  await see('Your private proof')
  assert.equal(posts.length, initial)
  assert.deepEqual(external, [])
  assert.deepEqual(errors, [])
  console.log(
    'Mobile CSV and Apple XML, unsigned proofs, export and verification passed. No practice POSTs or third-party requests.',
  )
} finally {
  await browser.close()
}
