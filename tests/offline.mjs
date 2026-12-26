import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1140, height: 860 } })
  page.setDefaultTimeout(5000)
  const requests = []
  const errors = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url())
  })
  await page.goto(new URL('../submission/Hushpass-verify.html', import.meta.url).href)
  await page
    .locator('input[type=file]')
    .setInputFiles(fileURLToPath(new URL('../submission/signed-example.json', import.meta.url)))
  await page.getByText('Verify locally').click()
  await page.getByText('Proof verified').waitFor()
  await page.getByText('Try a different challenge').click()
  await page.getByText('Invalid proof').waitFor()
  await page.getByText('Restore original proof').click()
  await page.getByText('Proof verified').waitFor()
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log('Offline verifier accepted signed proof, rejected new challenge and made no HTTP requests.')
} finally {
  await browser.close()
}
