import { build } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { closeProofWorkers, prove } from '../proof/index.js'
import { check } from '../src/credential.js'
import { ALTERNATE_RULE, DEFAULT_RULE } from '../proof/rule.js'
import sample from '../src/data/sample.json' with { type: 'json' }
import issuer from '../src/data/issuer.json' with { type: 'json' }
import verificationKey from '../proof/verification-key.js'
import forkSnapshot from '../court/examples/fork.json' with { type: 'json' }

// Keep proof verification usable across machines with no web server or API.
// The consumer receives a single HTML file with the public verification keys.
const output = new URL('../submission/', import.meta.url)
await mkdir(output, { recursive: true })
const result = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false,
    cssCodeSplit: false,
    lib: { entry: 'src/standalone.jsx', formats: ['iife'], name: 'HushpassVerifier' },
    rolldownOptions: { output: { codeSplitting: false } },
  },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
})
const assets = (Array.isArray(result) ? result : [result]).flatMap((entry) => entry.output)
const js = assets.find((a) => a.type === 'chunk').code
const css = assets.find((a) => a.fileName.endsWith('.css')).source
if (js.includes(sample.salt) || /<\/script/i.test(js) || /<\/style/i.test(css))
  throw Error('Unexpected inline contents')
const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Hushpass · Offline verifier</title>
<style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`
await writeFile(new URL('Hushpass-verify.html', output), html)
await writeFile(new URL('verification-key.json', output), JSON.stringify(verificationKey, null, 2) + '\n')
await writeFile(new URL('demo-issuer-public.jwk.json', output), JSON.stringify(issuer, null, 2) + '\n')
await writeFile(new URL('Kleros-v2-fork.json', output), JSON.stringify(forkSnapshot, null, 2) + '\n')
try {
  for (const [name, rule] of [
    ['signed-example', DEFAULT_RULE],
    ['signed-example-six-nights', ALTERNATE_RULE],
  ]) {
    const challenge = randomBytes(16).toString('hex')
    const bundle = await prove(sample.minutes, challenge, rule, sample.salt)
    const packet = { challenge, bundle, credential: sample.credential }
    const result = await check(packet, { rule, challenge })
    if (!result.valid || !result.signed) throw Error('Fixture did not verify')
    await writeFile(new URL(name + '.json', output), JSON.stringify(packet, null, 2) + '\n')
    await writeFile(new URL(name + '-request.json', output), JSON.stringify({ rule, challenge }, null, 2) + '\n')
  }
} finally {
  await closeProofWorkers()
}
console.log('Wrote the standalone verifier, two proof/request pairs, public keys and v2 fork snapshot to submission/')
