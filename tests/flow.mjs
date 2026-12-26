// Requires a running Hushpass service. Run npm run e2e after npm run demo.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const site = 'http://127.0.0.1:' + (process.env.PORT || 4173)
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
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
  await page.goto(site)
  await fit()
  await click('Generate proof')
  await see('Review your proof')
  await click('Verify proof')
  await click('Verify locally')
  await see('Proof verified')
  await click('Try a different challenge')
  await see('Invalid proof')
  await click('Restore original proof')
  await see('Proof verified')
  await click('Back to rewards')
  await click('Share proof & claim')
  await see('Review your pass')
  const [session, claim] = posts
  assert.deepEqual(session, ['/api/session', { inventory: 'limited' }])
  assert.equal(claim[0], '/api/claim')
  assert.deepEqual(Object.keys(claim[1].packet).sort(), ['bundle', 'challenge', 'signature'])
  assert(!JSON.stringify(claim).includes('436,392'))
  await click('Inspect evidence')
  const evidence = JSON.parse(await page.locator('dialog pre').innerText())
  assert.deepEqual(Object.keys(evidence), ['policy', 'report', 'receipt'])
  await click('Close')
  await click('Challenge offer')
  await see('Decide the dispute')
  await click('Compensate participant')
  await see('Participant wins')
  await click('Withdraw bond')
  await see('Transfer confirmed')
  await click('New demo')
  await click('Demo settings')
  await page.getByText('Full inventory').click()
  await click('Generate proof')
  await click('Share proof & claim')
  await see('Free day pass')
  await click('Accept pass')
  await see('Pass accepted')
  await click('Withdraw bond')
  await see('Transfer confirmed')
  await click('New demo')
  console.log('Verified proof, rejected modified challenge, inspected evidence and withdrew both outcomes.')
  const initial = posts.length
  await page.setViewportSize({ width: 375, height: 812 })
  await fit()
  await click('Edit nights')
  await page.getByRole('spinbutton').first().fill('315')
  await click('Save week')
  await see('1 more needed')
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
  assert.equal(packet.signature, null)
  await click('Open verifier')
  await page.locator('input[type=file]').setInputFiles(proof)
  await click('Verify locally')
  await see('Proof verified')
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
