import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { tracks } from '../src/race.js'
import { assets } from './assets.js'
import { room } from './room.js'

const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' }
const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
  "connect-src 'self'", "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ')

function localRequest(req) {
  const { host, origin } = req.headers
  const port = req.socket.localPort
  const suffix = port === 80 ? '' : ':' + port
  if (host !== '127.0.0.1' + suffix && host !== 'localhost' + suffix) return false
  if (origin !== undefined || req.method === 'POST') {
    if (origin !== 'http://' + host) return false
  }
  // A link may open a page from elsewhere. Only this origin may embed the
  // resources or operate a runner. Older clients may omit Fetch Metadata.
  const site = req.headers['sec-fetch-site']
  return !site || site === 'same-origin' || site === 'none' ||
    (req.method === 'GET' && req.headers['sec-fetch-mode'] === 'navigate')
}

async function readMessage(req) {
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type'])) return null
  const length = Number(req.headers['content-length'])
  if (!Number.isInteger(length) || length < 1 || length > 8192) return null
  const parts = []
  for await (const part of req) parts.push(part)
  try {
    const body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts)))
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null
  }
  catch { return null }
}

const send = (stream, message) => stream.write(JSON.stringify(message) + '\n')

function connect(selected, res, body) {
  if (res.destroyed) return
  const session = selected.connect(body, {
    send(frame) {
      // Bound a stalled client's output without slowing the other player.
      if (!res.destroyed && !res.writableNeedDrain) send(res, frame)
    },
    close: () => res.end(),
  })
  if (!session.welcome) return res.writeHead(session.status).end()
  res.once('close', session.leave)
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' })
  send(res, session.welcome)
}

export function makeServer() {
  const rooms = new Map([...tracks].map(([id,world]) => [id,room(world,randomUUID)]))
  const server = createServer({ headersTimeout: 10000, requestTimeout: 15000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Security-Policy', policy)
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    if (!localRequest(req)) return res.writeHead(403).end()
    const path = req.url.split('?')[0]
    const file = path === '/' ? '/index.html' : path
    try {
      if (req.method === 'POST' && (path === '/race/join' || path === '/race/input')) {
        const query = new URLSearchParams(req.url.slice(path.length))
        const selected = rooms.get(query.get('map') ?? 'sunwell')
        if (!selected || query.size > 1 || (query.size && !query.has('map'))) return res.writeHead(404).end()
        const body = await readMessage(req)
        if (!body) return res.writeHead(400).end()
        if (path === '/race/join') return connect(selected, res, body)
        return res.writeHead(selected.input(body)).end()
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && assets.has(file)) {
        const path = fileURLToPath(new URL('..' + file, import.meta.url))
        if (await realpath(path) !== path) return res.writeHead(404).end()
        const body = await readFile(path)
        const type = types[file.split('.').pop()]
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' })
        return res.end(body)
      }
    } catch (error) {
      if (res.destroyed || res.headersSent) return res.destroy()
      if (error.code !== 'ENOENT') return res.writeHead(400).end()
    }
    res.writeHead(404).end()
  })
  server.on('close', () => { for (const active of rooms.values()) active.stop() })
  return server
}
