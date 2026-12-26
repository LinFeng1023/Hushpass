import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import sample from '../src/data/sample.json' with { type: 'json' }

const root = fileURLToPath(new URL('../', import.meta.url))
const read = async name => JSON.parse(await readFile(new URL(`../submission/${name}.json`, import.meta.url), 'utf8'))
const expectKeys = (object, keys) => assert.deepEqual(Object.keys(object).sort(), keys.split(' ').sort())
const pairs = await Promise.all(['signed-example', 'signed-example-six-nights'].map(async name => {
  const [packet, request] = await Promise.all([read(name), read(`${name}-request`)])
  expectKeys(packet, 'challenge bundle credential')
  expectKeys(packet.bundle, 'version proof publicSignals')
  expectKeys(packet.bundle.proof, 'pi_a pi_b pi_c protocol curve')
  expectKeys(packet.credential, 'source weekStart weekEnd signature')
  expectKeys(request, 'challenge rule')
  expectKeys(request.rule, 'minNights minMinutes')
  assert.equal(packet.challenge, request.challenge)
  return { packet, request }
}))
assert.deepEqual(pairs.map(({ request }) => request.rule), [
  { minNights: 5, minMinutes: 420 }, { minNights: 6, minMinutes: 360 },
])

const result = await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false,
    cssCodeSplit: false,
    lib: { entry: './judge/check.mjs', formats: ['iife'], name: 'HushpassJudge' },
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
const assets = (Array.isArray(result) ? result : [result]).flatMap(entry => entry.output)
const chunks = assets.filter(asset => asset.type === 'chunk')
assert.equal(chunks.length, 1, 'The verifier must fit in one inline script')
const [{ code }] = chunks
const { source: css } = assets.find(asset => asset.fileName.endsWith('.css'))
assert.doesNotMatch(code, /<\/script/i)
assert.doesNotMatch(css, /<\/style/i)
const publicJSON = JSON.stringify(pairs).replaceAll('<', '\\u003c')
const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Hushpass · 30-second proof check</title>
<style>${css}</style>
</head><body><div id="root"></div>
<script type="application/json" id="fixtures">${publicJSON}</script>
<script>${code}</script></body></html>
`
assert(!html.includes(sample.salt), 'The record salt must stay out of the checker')
assert(!html.includes(JSON.stringify(sample.minutes)), 'The private witness must stay out of the checker')
const output = process.argv[2] ? resolve(process.argv[2]) : new URL('Hushpass-check.html', import.meta.url)
await writeFile(output, html)
console.log(`Wrote ${output}`)
