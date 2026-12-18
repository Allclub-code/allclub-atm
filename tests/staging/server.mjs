import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { fixture } from './fixture.mjs'
const db = await fixture(process.env.PGHOST)
const root = new URL('../../', import.meta.url)
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html'
  try {
    if (file === 'gateway' && req.method === 'POST') {
      if (
        req.headers['sec-fetch-site'] === 'cross-site' ||
        !req.headers['content-type']?.startsWith('application/json')
      )
        throw Error()
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 30000) throw Error()
      }
      const p = JSON.parse(raw)
      const result =
        p.op === 'demo'
          ? await db.demo(p.role, p.campus)
          : await db.bank(p, req.headers['x-accu-session'])
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(result))
      return
    }
    if (
      !/^(assets\/[\w.-]+|index\.html|app\.webmanifest|offline\.html|sw\.js|bank\.css|bank\.js|workstation\.js|allclub-barcode\.js)$/.test(
        file,
      )
    ) {
      res.writeHead(404)
      res.end()
      return
    }
    let content = await readFile(new URL(file, root))
    if (file === 'index.html')
      content = String(content).replace('<head>', '<head><meta name="synthetic" content="true">')
    res.setHeader(
      'Content-Type',
      {
        html: 'text/html; charset=utf-8',
        svg: 'image/svg+xml',
        js: 'text/javascript',
        css: 'text/css',
        woff2: 'font/woff2',
        png: 'image/png',
        webmanifest: 'application/manifest+json',
      }[file.split('.').pop()] || 'text/plain',
    )
    res.end(content)
  } catch (e) {
    res.writeHead(e.status || 503, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: e.status ? e.message : 'Staging unavailable' }))
  }
})
server.listen(Number(process.env.PORT || 3000), '0.0.0.0')
process.on('SIGTERM', async () => {
  server.close()
  await db.close()
  process.exit()
})
