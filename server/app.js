import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { advance } from '../src/simulation.js'
import { validLink, tracks } from '../src/race.js'
import { createArena, join, disconnect, snapshot, stepArena, submit } from './arena.js'

const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' }
// This checkout also holds tests, recordings and server code. Serve only
// the browser entry points and their modules, even in a dirty working tree.
const pages = ['index', 'guide', 'learn', 'portals', 'prediction', 'match']
const modules = [
  'agents', 'bsp', 'connection', 'course', 'doorways', 'gates', 'guide', 'input',
  'latency', 'learn', 'loop', 'main', 'map', 'match-map', 'match-ui', 'match',
  'movement', 'network', 'playback', 'plot', 'portal-render', 'portals', 'prediction',
  'race', 'render', 'rounds', 'runners', 'scene', 'scope', 'simulation', 'steering',
  'stream', 'switchback', 'trace', 'updraft-light', 'updraft', 'visibility',
]
const assets = new Set([
  ...pages.flatMap(name => ['/' + name + '.html', '/' + (name === 'index' ? 'style' : name) + '.css']),
  ...modules.map(name => '/src/' + name + '.js'),
])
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

// One two-seat room per map. Keys stay in the private response and POST
// bodies. Never put them into snapshots, URLs, static files or console output.
function room(world) {
  let arena = createArena(world), timer
  const peers = [null, null], tickets = [null, null]

  function deliver(id, frame) {
    const peer = peers[id]
    // Bound a stalled client's output without slowing the other player.
    if (!peer || peer.stream.destroyed || peer.stream.writableNeedDrain) return
    send(peer.stream, frame)
  }

  function run() {
    if (timer) return
    let last = performance.now(), remainder = 0
    timer = setInterval(() => {
      const now = performance.now()
      remainder = advance(remainder, (now - last) / 1000, () => stepArena(arena, deliver))
      last = now
      if (arena.seats.some(Boolean)) return
      clearInterval(timer)
      timer = null
      arena = createArena(world)
    }, 4)
    timer.unref()
  }

  function connect(res, body) {
    if (Object.keys(body).length !== 2 || !validLink(body.link) ||
        !(body.resume === null || typeof body.resume === 'string')) return res.writeHead(400).end()
    let id = arena.seats.findIndex((seat, i) => seat && tickets[i] === body.resume)
    const resumed = id !== -1
    if (!resumed) id = arena.seats.indexOf(null)
    if (id === -1) return res.writeHead(409).end()
    if (res.destroyed) return

    if (peers[id]) {
      disconnect(arena, arena.seats[id])
      peers[id].stream.end()
    }
    const seat = join(arena, id, body.link)
    tickets[id] = randomUUID()
    const peer = { stream: res, key: randomUUID() }
    peers[id] = peer
    res.once('close', () => {
      if (peers[id] !== peer) return
      peers[id] = null
      disconnect(arena, seat)
    })
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' })
    send(res, { id, key: peer.key, resume: tickets[id], resumed, initial: snapshot(arena) })
    run()
  }

  function input(res, body) {
    const id = peers.findIndex(peer => peer && peer.key === body.key)
    if (id === -1) return res.writeHead(401).end()
    if (Object.keys(body).length !== 2 || !submit(arena, arena.seats[id], body.batch)) {
      return res.writeHead(400).end()
    }
    return res.writeHead(204).end()
  }
  return { connect, input, stop: () => clearInterval(timer) }
}

export function makeServer() {
  const rooms = new Map([...tracks].map(([id,world]) => [id,room(world)]))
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
        if (path === '/race/join') return selected.connect(res, body)
        return selected.input(res, body)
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
