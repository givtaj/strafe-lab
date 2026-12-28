import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { on, once } from 'node:events'
import { preview } from '../pages/preview.js'
import { MessageChannel } from 'node:worker_threads'
import { tracks, defaultLink, defaultInput } from '../src/race.js'
import { room } from '../server/room.js'
import { attach } from '../pages/ports.js'

test('Pages builds a closed set of browser files under a project subpath', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'strafe-pages-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const build = () => spawnSync(process.execPath, [
    fileURLToPath(new URL('../pages/build.js', import.meta.url)), dir,
  ], { encoding: 'utf8' })
  const result = build()
  assert.equal(result.status, 0, result.stderr)
  const base = new URL('https://example.org/strafe-lab/')
  const seen = new Set(['index.html', 'guide.html'])
  for (const path of seen) {
    const source = await readFile(join(dir, path), 'utf8')
    assert.doesNotMatch(source, /127\.0\.0\.1|localhost|\bfetch\(|['"]node:|\/race\/(?:join|input)/, path)
    if (path === 'play.html') {
      assert.match(source, /connect-src wss:\/\/strafe-lab-rooms\.givtaj\.workers\.dev\/v1\/play;/)
      assert.match(source, /name="room-server" content="wss:\/\/strafe-lab-rooms\.givtaj\.workers\.dev\/v1\/play"/)
      const arena = 'https://strafe-ioquake3.givtaj.workers.dev/'
      assert.equal(source.split(arena).length, 2, 'one opt-in link to the separate ioquake3 lobby')
      assert.ok(source.includes(`<a class="openarena" href="${arena}" rel="noreferrer">`))
      assert.match(source, /Play ioquake3<small>OpenArena/)
    } else if (path.endsWith('.html')) assert.match(source, /connect-src 'none'/, path)
    const refs = path.endsWith('.html') ? /(?:src|href)="([^"]+)"/g :
      /(?:from\s+|new URL\()'(\.[^']+)'/g
    for (const [, ref] of source.matchAll(refs)) {
      const url = new URL(ref, new URL(path, base))
      if (url.protocol === 'data:' || ref.startsWith('https://')) continue
      assert.equal(url.origin, base.origin)
      assert.ok(url.pathname.startsWith(base.pathname), path + ' → ' + ref)
      seen.add(url.pathname.slice(base.pathname.length) || 'index.html')
    }
  }
  for (const file of ['learn.html', 'match.html', 'prediction.html', 'portals.html',
    'play.html', 'src/invite.js', 'online/game.js', 'pages/worker.js', 'server/room.js', 'server/bot.js']) assert.ok(seen.has(file), file)
  const files = await readdir(dir, { recursive: true })
  assert.deepEqual(files.sort(), [...seen, 'src', 'online', 'pages', 'server', '.nojekyll', 'LICENSE'].sort())
  assert.equal(await readFile(join(dir,'LICENSE'),'utf8'), await readFile(new URL('../LICENSE',import.meta.url),'utf8'))
  await writeFile(join(dir, 'unrelated.txt'), 'preserve')
  assert.notEqual(build().status, 0)
  assert.equal(await readFile(join(dir, 'unrelated.txt'), 'utf8'), 'preserve')
})

function workers(t) {
  const rooms = new Map([...tracks].map(([id, world]) => [id, room(world, randomUUID)]))
  t.after(() => { for (const race of rooms.values()) race.stop() })
  const link = { ...defaultLink(), rtt: 0 }
  return async function open(map = 'sunwell', resume = null) {
    const { port1, port2 } = new MessageChannel()
    t.after(() => { port1.close(); port2.close() })
    attach(port2, rooms)
    const inbox = on(port1,'message')
    const send = data => port1.postMessage(data)
    async function read() {
      const { value: [message] } = await inbox.next()
      if (message.packet) send({ type: 'read' })
      return message
    }
    send({ type: 'join', map, body: { link, resume } })
    const { packet, status } = await read()
    return { ...packet, status, read, send }
  }
}

test('two worker ports share a bot and a runner, with isolated maps and a rotated seat on reload',
  { timeout: 8000 }, async t => {
    const open = workers(t)
    const a = await open(), b = await open(), c = await open('updraft', a.resume)
    assert.deepEqual([a.id, b.id, c.id, c.resumed], [0, 1, 0, false])
    assert.equal((await open()).status, 409)
    const batch = { first: 1, skip: 0, commands: [{ ...defaultInput(), forward: 1 }],
      link: { ...defaultLink(), rtt: 0 }, action: 'route' }
    a.send({ type: 'input', body: { key: a.key, batch } })
    let frame
    do { frame = (await b.read()).packet } while (frame.runners[0].ack < 1)
    assert.ok(frame.runners[0].z < a.initial.runners[0].z)
    assert.equal(frame.bot.replans, 1)
    assert.equal((await c.read()).packet.bot.replans, 0)
    assert.ok(!JSON.stringify(frame).includes(a.key) && !JSON.stringify(frame).includes(a.resume))
    const back = await open('sunwell', a.resume)
    assert.equal(back.resumed, true)
    assert.equal(back.id, a.id)
    assert.notEqual(back.resume, a.resume)
    assert.equal(back.initial.bot.replans, 1)
    assert.equal(back.initial.runners[0].ack, 0)
    assert.equal((await open('sunwell', a.resume)).status, 409)
    b.send({ type: 'leave' })
    let status
    do { status = (await b.read()).status } while (status === undefined)
    assert.equal(status, 0)
    assert.equal((await open('sunwell', b.resume)).resumed, true)
  })

test('worker ports reject unknown maps, another seat’s input key and client positions',
  { timeout: 5000 }, async t => {
    const open = workers(t)
    assert.equal((await open('missing')).status, 400)
    const a = await open(), b = await open()
    const batch = { first: 1, skip: 0, commands: [defaultInput()], link: defaultLink(), action: null }
    a.send({ type: 'input', body: { key: b.key, batch } })
    b.send({ type: 'input', body: { key: b.key, batch: { ...batch, position: 99 } } })
    for (const port of [a,b]) {
      let status
      do { status = (await port.read()).status } while (status === undefined)
      assert.equal(status, 400)
    }
  })

test('invite preview serves only the supplied in-memory site on loopback', async t => {
  const bundle = new Map([['index.html','home'],['play.html','invite'],['src/play.js','game']])
  const server = preview(bundle)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:'+server.address().port+'/strafe-lab/'
  assert.equal(await (await fetch(base)).text(),'home')
  assert.equal(await (await fetch(base+'play.html?check=relay')).text(),'invite')
  assert.equal((await fetch(base+'play.html',{headers:{Origin:'https://example.org'}})).status,403)
  for (const path of ['online/worker.js','wrangler.jsonc','../play.html','src/../server/app.js']) {
    assert.equal((await fetch(base+path)).status,404)
  }
  assert.equal((await fetch(base+'play.html',{method:'POST'})).status,404)
})
