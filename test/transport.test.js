import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { get } from 'node:http'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { makeServer } from '../server/app.js'
import { messages } from '../src/stream.js'
import { defaultInput, defaultLink } from '../src/race.js'

test('the wire reader accepts split lines and multiple frames in one read', async () => {
  const stream = new ReadableStream({
    start(writer) {
      for (const piece of ['{"a":', '1}\n{"b":2}\n{"c"', ':3}\n']) {
        writer.enqueue(new TextEncoder().encode(piece))
      }
      writer.close()
    },
  })
  const frames = []
  for await (const packet of messages(stream)) frames.push(packet)
  assert.deepEqual(frames, [{ a: 1 }, { b: 2 }, { c: 3 }])
})

test('a stream bounds each frame independently, including split UTF-8 characters', async () => {
  const bytes = new TextEncoder()
  const data = bytes.encode('{"title":"▲"}\n')
  const body = new ReadableStream({
    start(writer) {
      for (const byte of data) writer.enqueue(Uint8Array.of(byte))
      writer.enqueue(bytes.encode('{"a":1}\n'.repeat(2200)))
      writer.close()
    },
  })
  const stream = messages(body)
  assert.deepEqual((await stream.next()).value, { title: '▲' })
  let count = 0
  for await (const packet of stream) count++
  assert.equal(count, 2200)
  assert.ok(!body.locked)
})

test('incomplete, invalid and oversized frames fail without echoing wire data', async () => {
  for (const [parts, reason] of [
    [['{"key":"private"}'], 'Incomplete race frame'],
    [['{"key":"private",}\n'], 'Invalid race frame'],
    [[Uint8Array.of(34, 255, 34, 10)], 'Invalid race frame'],
    [['x'.repeat(16000), 'x'.repeat(385)], 'Race frame too large'],
    [['x'.repeat(18000) + '\n'], 'Race frame too large'],
  ]) {
    const body = new ReadableStream({
      start(writer) {
        for (const part of parts) {
          writer.enqueue(typeof part === 'string' ? new TextEncoder().encode(part) : part)
        }
        writer.close()
      },
    })
    await assert.rejects(messages(body).next(), { message: reason })
    assert.ok(!body.locked)
  }
})

async function listen(t) {
  const server = makeServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const stop = new AbortController()
  t.after(() => {
    stop.abort()
    server.close()
    server.closeAllConnections()
  })
  const post = (path, data, headers) => fetch(url + path, {
    method: 'POST', signal: stop.signal, body: JSON.stringify(data),
    headers: { origin: url, 'Content-Type': 'application/json', ...headers },
  })
  return { url, post }
}

test('the dev command explains bad or occupied ports and leaves the existing lab running', async t => {
  const { url } = await listen(t)
  const launch = port => spawnSync(process.execPath, [fileURLToPath(new URL('../server.js', import.meta.url))],
    { env: { ...process.env, PORT: port }, encoding: 'utf8', timeout: 5000 })
  for (const port of ['', 'NaN', '1e3', '-1', '65536']) {
    const result = launch(port)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /decimal PORT/)
  }
  const busy = launch(new URL(url).port)
  assert.equal(busy.status, 1)
  assert.match(busy.stderr, /PORT=0 npm run dev/)
  assert.equal((await fetch(url)).status, 200)
})

test('all pages, styles and transitive modules resolve from the public file list', async t => {
  const { url } = await listen(t)
  const files = new Set(['/', '/guide.html', '/learn.html', '/portals.html', '/prediction.html', '/match.html'])
  for (const path of files) {
    const response = await fetch(url + path)
    assert.equal(response.status, 200, path)
    const type = path.endsWith('.js') ? 'javascript' : path.endsWith('.css') ? 'css' : 'html'
    assert.equal(response.headers.get('content-type'), 'text/' + type + '; charset=utf-8', path)
    const source = await response.text()
    const links = type === 'html' ? /(?:src|href)="([^"]+)"/g : /(?:from|import)\s+['"](\.[^'"]+)['"]/g
    for (const [, ref] of source.matchAll(links)) {
      const location = new URL(ref, response.url)
      if (location.origin === url) files.add(location.pathname)
    }
  }
  for (const path of ['/guide.css', '/src/guide.js', '/src/doorways.js', '/src/stream.js', '/src/visibility.js']) {
    assert.ok(files.has(path), path)
  }
})

test('only local hosts can open the lab and outside links can navigate without embedding it', async t => {
  const { url } = await listen(t)
  const read = headers => new Promise((resolve, reject) => {
    get(url + '/', { headers }, res => { res.resume(); resolve(res) }).on('error', reject)
  })
  const local = await read({ host: 'localhost:' + new URL(url).port })
  assert.equal(local.statusCode, 200)
  assert.equal(local.headers['x-content-type-options'], 'nosniff')
  assert.equal(local.headers['referrer-policy'], 'no-referrer')
  assert.equal(local.headers['cross-origin-resource-policy'], 'same-origin')
  assert.match(local.headers['content-security-policy'], /frame-ancestors 'none'/)
  assert.match(local.headers['content-security-policy'], /connect-src 'self'/)
  for (const headers of [{ host: 'not-local.invalid' }, { host: 'localhost:1' },
    { origin: 'https://other.invalid' }, { 'sec-fetch-site': 'same-site' },
    { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors' }]) {
    assert.equal((await read(headers)).statusCode, 403)
  }
  assert.equal((await read({ 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate' })).statusCode, 200)
  const head = await fetch(url + '/', { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')
})

test('malformed join and input packets never occupy either seat', async t => {
  const { url, post } = await listen(t)
  for (const route of ['/race/join','/race/input']) {
    for (const body of ['null', 'true', '[]', '"a"', '{', Uint8Array.of(123, 34, 255, 34, 58, 49, 125)]) {
      const response = await fetch(url + route, {
        method: 'POST', headers: { origin: url, 'content-type': 'application/json' }, body,
      })
      assert.equal(response.status, 400)
    }
    assert.equal((await post(route + '?extra=true', {})).status, 404)
    assert.equal((await post(route + '?map=sunwell&extra=true', {})).status, 404)
  }
  for (let id = 0; id < 2; id++) {
    const response = await post('/race/join', { resume: null, link: defaultLink() },
      { 'Content-Type': 'application/json; charset=UTF-8' })
    assert.equal(response.status, 200)
    const stream = messages(response.body)
    assert.equal((await stream.next()).value.id, id)
    await stream.return()
  }
})

test('loopback serves browser assets only and restricts both POST routes to local JSON', async t => {
  const { url, post } = await listen(t)
  for (const path of ['/', '/src/race.js', '/prediction.html']) {
    assert.equal((await fetch(url + path)).status, 200)
  }
  for (const path of ['/server.js', '/server/arena.js', '/test/route.test.js',
    '/.git/config', '/race/join', '/race/input', '/output/playwright/proof.png']) {
    assert.equal((await fetch(url + path)).status, 404)
  }
  const login = { resume: null, link: defaultLink() }
  assert.equal((await post('/race/join', login, { origin: 'https://other.invalid' })).status, 403)
  assert.equal((await post('/race/input', {}, { origin: 'null' })).status, 403)
  assert.equal((await post('/race/join', login, { 'Content-Type': 'text/plain' })).status, 400)
  assert.equal((await post('/race/join', { ...login, resume: 'x'.repeat(9000) })).status, 400)
  assert.equal((await post('/race/join', { ...login, position: 99 })).status, 400)
  assert.equal((await post('/race/input', { key: 'unknown', batch: {} })).status, 401)
  assert.equal((await post('/src/race.js', {})).status, 404)
})

test('Sunwell and Updraft each own two seats and independent controls and resume tickets',
  { timeout:8000 }, async t => {
    const { post } = await listen(t)
    const link = { ...defaultLink(), rtt:0 }
    const login = { link, resume:null }
    const join = '/race/join?map='
    for (const name of ['unknown','constructor','updraft&map=sunwell']) {
      assert.equal((await post(join+name,login)).status,404)
    }
    const open = async (name,resume=null) => {
      const res = await post(join+name,{ link,resume })
      assert.equal(res.status,200)
      const stream = messages(res.body)
      const first = (await stream.next()).value
      assert.equal(first.initial.map,name)
      return { ...first,stream }
    }
    const a=await open('sunwell'), b=await open('updraft',a.resume)
    assert.equal(b.resumed,false)
    const c=await open('sunwell'), d=await open('updraft')
    assert.deepEqual([a.id,b.id,c.id,d.id],[0,0,1,1])
    assert.equal((await post('/race/join',login)).status,409)
    assert.equal((await post(join+'updraft',login)).status,409)
    const input = { key:b.key, batch:{ first:1, skip:0, action:'route', link, commands:[defaultInput()] } }
    assert.equal((await post('/race/input',input)).status,401)
    assert.equal((await post('/race/input?map=updraft',input)).status,204)
    let frame
    do { frame=(await d.stream.next()).value } while (frame.bot.replans===0)
    assert.equal(frame.bot.blocked,false)
    assert.equal(frame.runners[0].z,12.5)
    do { frame=(await c.stream.next()).value } while (!frame.runners[1])
    assert.equal(frame.bot.replans,0)
    assert.equal(frame.runners[0].z,10)
    await b.stream.return()
    const back=await open('updraft',b.resume)
    assert.equal(back.resumed,true)
    assert.equal(back.initial.bot.replans,1)
    for (const peer of [a,back,c,d]) await peer.stream.return()
  })

test('two actual streams share one server, with a late join, delayed input and a resumed seat',
  { timeout: 8000 }, async t => {
    const { post } = await listen(t)
    async function open(rtt, resume = null) {
      const response = await post('/race/join', { link: { ...defaultLink(), rtt }, resume })
      assert.equal(response.status, 200)
      const stream = messages(response.body)
      const hello = (await stream.next()).value
      return { ...hello, stream }
    }
    const a = await open(200)
    assert.equal(a.id, 0)
    assert.equal(a.initial.runners[1], null)
    const batch = {
      first: 1, skip: 0, action: null, link: defaultLink(),
      commands: Array(12).fill({ ...defaultInput(), forward: 1 }),
    }
    const postInput = (key, changes) => post('/race/input', { key, batch: { ...batch, ...changes } })
    assert.equal((await postInput(a.key, { commands: [{ ...defaultInput(), x: 1 }] })).status, 400)
    assert.equal((await postInput(a.key)).status, 204)
    assert.equal((await postInput(a.key)).status, 400)
    let confirmed
    do {
      confirmed = (await a.stream.next()).value
      assert.equal(confirmed.tick % 6, 0)
    } while (confirmed.runners[0].ack < 12)
    assert.ok(confirmed.tick >= a.initial.tick + 26)
    assert.ok(confirmed.runners[0].z < a.initial.runners[0].z)
    assert.notEqual(confirmed.bot.x, a.initial.bot.x)
    const b = await open(0)
    assert.equal(b.id, 1)
    assert.equal(b.initial.runners[0].ack, 12)
    assert.equal(b.initial.runners[1].rtt, 0)
    assert.ok(!JSON.stringify(b.initial).includes(a.key))
    assert.ok(!JSON.stringify(b.initial).includes(a.resume))
    assert.equal((await post('/race/join', { resume: null, link: defaultLink() })).status, 409)
    assert.equal((await postInput(b.key, { action: 'route', link: { ...defaultLink(), rtt: 0 } })).status, 204)
    let fromA, fromB
    do { fromA = (await a.stream.next()).value } while (!fromA.bot.blocked)
    do { fromB = (await b.stream.next()).value } while (fromB.tick < fromA.tick)
    assert.deepEqual(fromA, fromB)
    await a.stream.return()
    let vacant
    do { vacant = (await b.stream.next()).value } while (vacant.runners[0])
    const again = await open(600, a.resume)
    assert.ok(again.resumed)
    assert.equal(again.id, a.id)
    assert.equal(again.initial.runners[0].ack, 0)
    assert.ok(again.initial.runners[0].z < a.initial.runners[0].z)
    assert.ok(again.initial.runners[1])
    assert.equal((await postInput(a.key)).status, 401)
    await again.stream.return()
    await b.stream.return()
  })
