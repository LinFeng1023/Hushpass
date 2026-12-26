import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const artifact = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2]))
  : new URL('Hushpass-check.html', import.meta.url)
const html = await readFile(artifact, 'utf8')
const fixtureTag = /(<script type="application\/json" id="fixtures">)(.*?)(<\/script>)/
const match = html.match(fixtureTag)
assert(match, 'Expected an inline public fixture')
const originals = JSON.parse(match[2])
const browser = await chromium.launch()
const scratch = await mkdtemp(fileURLToPath(new URL('.judge-test-', import.meta.url)))
const requests = []
const errors = []

async function open(url, viewport) {
  const mobile = viewport.width < 500
  const page = await browser.newPage({ offline: true, viewport, isMobile: mobile, hasTouch: mobile })
  page.setDefaultTimeout(10000)
  page.on('request', request => {
    if (request.url() !== url.href && !request.url().startsWith('blob:')) requests.push(request.url())
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(url.href)
  return page
}

async function checkWidth(page) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal scrolling')
}

try {
  const page = await open(artifact, { width: 320, height: 700 })
  await checkWidth(page)
  assert.equal(await page.locator('[data-state="pass"]').count(), 0)
  const started = performance.now()
  await page.getByRole('button', { name: 'Run proof checks' }).click()
  await page.getByText('Two signed proofs verified. The verifier rejected the old proof for the changed rule.', { exact: true }).waitFor()
  const seconds = (performance.now() - started) / 1000
  assert.equal(await page.locator('[data-state="pass"]').count(), 2)
  assert.equal(await page.locator('[data-state="expected"]').count(), 1)
  await page.getByText('Same commitment and same signature.', { exact: false }).waitFor()
  await page.getByText('Inspect the public proof packets and requests', { exact: true }).click()
  const raw = JSON.parse(await page.locator('#raw').innerText())
  assert.equal(raw.first.request.challenge, raw.changedRuleRequest.challenge)
  assert.notEqual(raw.first.request.challenge, raw.second.request.challenge)
  assert.deepEqual(raw.changedRuleRequest.rule, raw.second.request.rule)
  assert.deepEqual(raw.first, originals[0])
  assert.deepEqual(raw.second, originals[1])
  await checkWidth(page)
  await page.close()

  const altered = structuredClone(originals)
  const signature = altered[0].packet.credential.signature
  altered[0].packet.credential.signature = (signature.startsWith('A') ? 'B' : 'A') + signature.slice(1)
  altered[1].packet.bundle.publicSignals[1] = '0'
  const changedPath = pathToFileURL(resolve(scratch, 'changed-check.html'))
  await writeFile(changedPath, html.replace(fixtureTag, (_, start, _body, end) => start + JSON.stringify(altered) + end))
  const changed = await open(changedPath, { width: 1280, height: 720 })
  await changed.getByRole('button', { name: 'Run proof checks' }).click()
  await changed.getByText('The run did not match the expected demo results.', { exact: true }).waitFor()
  assert.equal(await changed.locator('#first-result').innerText(), 'Demo issuer signature failed')
  assert.equal(await changed.locator('#second-result').innerText(), 'Proof failed for this request')
  assert.equal(await changed.locator('[data-state="pass"]').count(), 0)
  await checkWidth(changed)
  assert.deepEqual(requests, [])
  assert.deepEqual(errors, [])
  console.log(`PASS · two signed proofs and one wrong-rule rejection in ${seconds.toFixed(2)}s in offline Chromium`)
  console.log('PASS · changed signature and public signal fail their checks; raw packets and challenge match')
  console.log('PASS · file://, zero external requests or browser errors, narrow and projection layouts fit')
} finally {
  await browser.close()
  await rm(scratch, { recursive: true, force: true })
}
