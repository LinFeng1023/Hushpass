import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createCourt } from '../court/index.mjs'
import { rewards } from './service.mjs'
import { closeProofWorkers } from '../proof/index.js'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const port = Number(process.env.PORT || 4173)
const dev = process.argv.includes('--dev')
const vite = dev ? await (await import('vite')).createServer({ server: { middlewareMode: true } }) : null
const court = await createCourt()
const dispatch = rewards(court)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.csv': 'text/csv',
}

const server = createServer(async (req, res) => {
  const reply = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(obj))
  }
  try {
    const host = req.headers.host
    if (!['localhost:' + port, '127.0.0.1:' + port].includes(host))
      return reply(403, { error: 'Local demos only.' })
    if (req.url.startsWith('/api/')) {
      if (
        req.method !== 'POST' ||
        req.headers['content-type'] !== 'application/json' ||
        (req.headers.origin && req.headers.origin !== 'http://' + host)
      )
        return reply(403, { error: 'Local JSON requests only.' })
      let body = ''
      for await (const part of req) {
        body += part
        if (body.length > 12000) return reply(413, { error: 'Request too large.' })
      }
      let data
      try {
        data = JSON.parse(body)
      } catch {
        return reply(400, { error: 'Invalid JSON.' })
      }
      return reply(200, await dispatch(req.url.slice(5), data))
    }
    if (vite) return vite.middlewares(req, res)
    const path = new URL(req.url, 'http://' + host).pathname
    const file = resolve(root, path === '/' ? 'index.html' : '.' + path)
    const mime = types[extname(file)]
    if (!file.startsWith(resolve(root) + sep) || !mime) return reply(404, { error: 'Not found.' })
    const bytes = await readFile(file)
    res.writeHead(200, {
      'Content-Type': mime,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob:; worker-src 'self' blob:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
    })
    res.end(bytes)
  } catch (err) {
    if (err.code === 'ENOENT') return reply(404, { error: 'Missing asset. Run npm run build.' })
    if (err.status === 400) return reply(400, { error: err.message })
    console.error(err.message)
    reply(500, { error: 'The local chain could not complete this step. Please start a new demo.' })
  }
})
server.listen(port, '127.0.0.1', () => console.log('Hushpass · local EVM · http://127.0.0.1:' + port))
for (const event of ['SIGINT', 'SIGTERM'])
  process.once(event, () =>
    server.close(async () => {
      await vite?.close()
      await court.close()
      await closeProofWorkers()
      process.exit()
    }),
  )
