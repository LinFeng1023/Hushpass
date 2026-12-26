import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const browser = await chromium.launch()
const artifact = (name) => new URL('../submission/' + name, import.meta.url)
const fromFile = (name) => JSON.parse(readFileSync(artifact(name)))
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1280, height: 720 } })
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
  const first = fromFile('signed-example-request.json')
  const second = fromFile('signed-example-six-nights-request.json')
  const changedCredential = fromFile('signed-example.json')
  changedCredential.credential.weekStart = '2026-12-18'
  changedCredential.credential.weekEnd = '2026-12-24'
  const files = page.locator('input[type=file]')
  const nights = page.getByRole('spinbutton', { name: 'Minimum nights' })
  const minutes = page.getByRole('spinbutton', { name: 'Minutes per night' })
  const challenge = page.getByRole('textbox', { name: 'Expected challenge' })
  const verify = () => page.getByRole('button', { name: 'Verify locally', exact: true }).click()
  const result = (text) => page.getByRole('status').getByText(text, { exact: true }).waitFor()

  await page.goto(artifact('Hushpass-verify.html').href)
  await challenge.fill(first.challenge)
  await files.setInputFiles(fileURLToPath(artifact('signed-example.json')))
  await verify()
  await result('Proof verified')
  assert.match(await page.getByRole('status').innerText(), /Issuer signature verified/)
  await page.getByRole('button', { name: 'Try another rule' }).click()
  await result('Proof rejected for this request')
  await page.getByRole('button', { name: 'Restore original request' }).click()
  await result('Proof verified')
  await page.getByRole('button', { name: 'Try a different challenge' }).click()
  await result('Proof rejected for this request')
  await challenge.fill(first.challenge)
  await files.setInputFiles({
    name: 'changed-credential.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(changedCredential)),
  })
  await verify()
  await result('Issuer signature invalid')

  await files.setInputFiles(fileURLToPath(artifact('signed-example-six-nights.json')))
  await nights.fill(String(second.rule.minNights))
  await minutes.fill(String(second.rule.minMinutes))
  await challenge.fill(second.challenge)
  await verify()
  await result('Proof verified')
  assert.deepEqual(fromFile('signed-example.json').credential, fromFile('signed-example-six-nights.json').credential)
  assert(!Object.hasOwn(fromFile('demo-issuer-public.jwk.json'), 'd'))
  assert.equal(fromFile('verification-key.json').nPublic, 5)
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log('Offline verifier accepted two independent requests, rejected a new rule and challenge for the old proof, and made zero HTTP requests.')
} finally {
  await browser.close()
}
