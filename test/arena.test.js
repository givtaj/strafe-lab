import test from 'node:test'
import assert from 'node:assert/strict'
import { createArena, join, disconnect, stepArena, snapshot, submit, GRACE } from '../server/arena.js'
import { newBot, botState, stepBot, changeRoute } from '../server/bot.js'
import { createClient, predict, accept, playback, sampleAt, gap } from '../src/playback.js'
import { defaultInput, defaultLink, lagTicks, BATCH, MAX_BATCH, MAX_PENDING, takeBatch } from '../src/race.js'
import { HZ } from '../src/movement.js'
import { lap } from '../experiments/routes.js'

const forward = { ...defaultInput(), forward: 1 }
const batch = (seat, commands, action = null) =>
  ({ first: seat.received + 1, skip: 0, commands, link: seat.link, action })
function advance(arena, times, receive) {
  for (let i=0; i<times; i++) stepArena(arena, receive)
}

test('invalid snapshots leave the camera, pending inputs and replay buffer intact', () => {
  const arena = createArena()
  join(arena, 0)
  join(arena, 1)
  assert.throws(() => createClient('0', snapshot(arena), 0), /Invalid race snapshot/)
  const client = createClient(0, snapshot(arena), 0)
  predict(client, forward, 1)
  const before = structuredClone(client)
  advance(arena, 6)
  for (const corrupt of [
    frame => { frame.tick = null },
    frame => { frame.runners[0].ack = 2 },
    frame => { delete frame.runners[0].ack },
    frame => { frame.runners[1].vx = Infinity },
    frame => { frame.runners[0].passed = 40 },
    frame => { frame.bot.target = -1 },
    frame => { frame.bot.ghost.stride = NaN },
    frame => { frame.runners = [] },
  ]) {
    const frame = snapshot(arena)
    corrupt(frame)
    assert.throws(() => accept(client, frame, 50), /Invalid/)
    assert.deepEqual(client, before)
  }
  assert.ok(accept(client, snapshot(arena), 51))
})

test('simultaneous finishes have one server tick at each lag, even with noisy returns', () => {
  for (let rtt = 0; rtt <= 600; rtt += 50) {
    const arena = createArena()
    const link = { rtt, jitter: true, loss: true }
    join(arena, 0, link)
    join(arena, 1, link)
    const clients = [0,1].map(id => createClient(id, snapshot(arena), 0))
    let inputs = []
    const finishes = [new Set(), new Set()]
    for (let t = 1; t <= 1000; t++) {
      const now = t * 1000 / HZ
      const cmd = { ...defaultInput(), ...lap[t-1] }
      for (const c of clients) predict(c, cmd, now)
      inputs.push(cmd)
      if (inputs.length === BATCH) {
        for (const seat of arena.seats) assert.ok(submit(arena, seat, batch(seat, inputs)))
        inputs = []
      }
      stepArena(arena, (id, frame) => {
        const c = clients[id]
        if (!accept(c, frame, now)) return
        assert.equal(c.correction, 0)
        assert.equal(c.pending.length, c.seq - frame.runners[id].ack)
        for (const runner of frame.runners) if (runner.finish) finishes[id].add(runner.finish)
      })
      for (const client of clients) playback(client, now, 100)
    }
    for (const c of clients) {
      const me = c.latest.runners[c.id]
      assert.deepEqual([...finishes[c.id]], [671 + lagTicks(rtt)])
      assert.equal(me.ticks, 666)
      assert.equal(me.passed, 3)
      assert.ok(c.latest.lost > 0)
      // At zero base delay, clamping negative jitter to zero means a
      // following update may tie a delayed one but cannot overtake it.
      assert.equal(c.stale > 0, rtt > 0)
      assert.equal(gap(c.predicted, me), 0)
    }
  }
})

test('authority rejects malformed, repeated, skipped and over-budget inputs before changing anything', () => {
  const arena = createArena(), seat = join(arena, 0)
  const base = batch(seat, [forward], 'route')
  for (const change of [
    { first: 2 }, { first: 0 }, { action: 'finish' }, { ticks: 1 }, { commands: [] },
    { skip: -1 }, { skip: MAX_PENDING }, { skip: 1.5 }, { skip: '1' },
    { commands: Array(MAX_BATCH+1).fill(forward) }, { commands: [forward, null] },
    { link: { ...seat.link, rtt: 125 } }, { link: { ...seat.link, loss: 'yes' } },
    ...[{ right: 2 }, { forward: Infinity }, { yaw: NaN }, { jump: 1 }, { x: 4 }].map(
      prop => ({ commands: [{...forward, ...prop}] })),
  ]) {
    assert.equal(submit(arena, seat, { ...base, ...change }), false)
    assert.equal(seat.received, 0)
    assert.equal(arena.bot.replans, 0)
  }
  assert.ok(submit(arena, seat, base))
  assert.equal(submit(arena, seat, base), false)
  assert.equal(arena.bot.replans, 1)
  assert.ok(submit(arena, seat, batch(seat, Array(MAX_BATCH).fill(forward))))
  assert.equal(submit(arena, seat, batch(seat, Array(MAX_BATCH).fill(forward))), false)
  for (let t=0; t<50; t++) {
    const before = seat.run.clock
    stepArena(arena)
    assert.ok(seat.run.clock - before <= 1)
  }
})

test('ordinary batches landing together keep a single jump in order at fixed lag', () => {
  for (const rtt of [0, 200, 600]) {
    const arena = createArena(), seat = join(arena, 0, { ...defaultLink(), rtt })
    const group = Array.from({ length: 7 }, defaultInput)
    group[5].jump = true
    assert.ok(submit(arena, seat, batch(seat, group)))
    assert.ok(submit(arena, seat, batch(seat, Array.from({ length: 5 }, defaultInput))))
    assert.equal(seat.skipped, 0)
    advance(arena, lagTicks(rtt) + 2)
    for (let seq = 1; seq <= 12; seq++) {
      stepArena(arena)
      assert.equal(seat.ack, seq)
      assert.equal(seat.run.player.y > 0, seq >= 6)
    }
    assert.equal(seat.queue.length, 0)
  }
})

test('one slow frame following a partial batch preserves every jump edge', () => {
  for (let tail=1; tail<BATCH; tail++) {
    const n = tail + MAX_BATCH
    for (let jump=0; jump<n; jump++) {
      const inputs = Array.from({ length:n },(_,i) => ({ ...defaultInput(), jump:i===jump }))
      const out = inputs.slice()
      const first = takeBatch(out,n,null,defaultLink())
      assert.equal(first.first,1)
      assert.equal(first.skip,0)
      assert.equal(first.commands.length,MAX_BATCH)
      assert.equal(out.length,tail)
      const last = takeBatch(out,n,null,defaultLink())
      assert.equal(last.first,1+MAX_BATCH)
      assert.deepEqual([...first.commands,...last.commands],inputs)
    }
  }
})

test('a stalled POST retires old unsent controls without a burst, a sequence reset or extra movement', () => {
  const arena = createArena(), seat = join(arena, 0)
  const c = createClient(0, snapshot(arena), 0)
  const sample = cmd => predict(c, cmd, c.seq * 1000 / HZ)
  const first = takeBatch(Array.from({ length: 5 }, () => sample(defaultInput())), 5, null, seat.link)
  const out = Array.from({ length: 64 }, () => sample(forward))
  for (let i=0; i<BATCH; i++) out.push(sample(defaultInput()))
  const recent = takeBatch(out, c.seq, null, seat.link)
  assert.equal(first.skip, 0)
  assert.equal(recent.first, 6)
  assert.equal(recent.skip, 64)
  assert.equal(recent.commands.length, BATCH)
  assert.equal(out.length, 0)
  advance(arena, 68)
  assert.ok(submit(arena, seat, first))
  assert.ok(submit(arena, seat, recent))
  assert.equal(submit(arena, seat, recent), false)
  advance(arena, 60, (_, frame) => accept(c, frame, arena.time*1000/HZ))
  assert.equal(seat.received, 73)
  assert.equal(seat.ack, c.seq)
  // The new arrival also overtakes the five still waiting in Node.
  assert.equal(seat.skipped, recent.skip + first.commands.length)
  assert.equal(seat.run.ticks, 0)
  assert.equal(c.pending.length, 0)
  assert.equal(gap(c.predicted, seat.run.player), 0)
})

test('one player can lower lag without advancing the other player or replaying old state', () => {
  const arena = createArena()
  const a = join(arena, 0, { ...defaultLink(), rtt: 600 }), b = join(arena, 1)
  const c = createClient(0, snapshot(arena), 0)
  let corrected = false
  for (let t=1; t<=360; t++) {
    const cmd = t < 150 ? forward : defaultInput()
    predict(c, cmd, t*1000/HZ)
    const link = { ...a.link, rtt: t < 55 ? 600 : 0 }
    assert.ok(submit(arena, a, { ...batch(a, [cmd]), link }))
    const prev = c.latest.tick
    stepArena(arena, (i, packet) => {
      if (!i && accept(c, packet, t*1000/HZ) && c.correction > 0) corrected = true
    })
    assert.ok(c.latest.tick >= prev)
    assert.equal(b.ack, 0)
    assert.equal(b.run.ticks, 0)
    assert.equal(b.link.rtt, 200)
  }
  assert.ok(a.skipped > 0 && c.stale > 0 && corrected)
  assert.equal(gap(c.predicted, a.run.player), 0)
  assert.equal(gap(c.predicted, c.latest.runners[0]), 0)
})

test('a disconnect clears queued movement, preserves the course and expires after grace', () => {
  const arena = createArena(), seat = join(arena, 0)
  for (let i=0; i<50; i++) {
    assert.ok(submit(arena, seat, batch(seat, Array(4).fill(forward))))
    advance(arena, 4)
  }
  assert.equal(seat.run.passed, 1)
  disconnect(arena, seat)
  advance(arena, GRACE-1)
  assert.equal(snapshot(arena).runners[0], null)
  const next = join(arena, 0)
  assert.equal(next.run.passed, 1)
  assert.equal(next.ack, 0)
  assert.equal(next.queue.length + next.outbound.length, 0)
  assert.ok(next.generation > seat.generation)
  assert.equal(Math.abs(next.run.player.vz), 0)
  disconnect(arena, next)
  advance(arena, GRACE)
  assert.equal(arena.seats[0], null)
  assert.equal(join(arena, 0).run.passed, 0)
})

test('the idle-tab strafe drill stays on its pad, scores nothing and resets only that seat', () => {
  const arena = createArena(), a = join(arena, 0), b = join(arena, 1)
  const generation = a.generation
  assert.ok(submit(arena, b, batch(b, [defaultInput()], 'drill')))
  const xs = []
  for (let i=0; i<1200; i++) {
    stepArena(arena)
    xs.push(b.run.player.x)
    assert.equal(b.run.passed, 0)
    assert.equal(b.run.player.z, 5.3)
  }
  assert.ok(Math.max(...xs) > 1 && Math.min(...xs) < -1)
  assert.ok(xs.every(x => Math.abs(x) < 1.4))
  assert.ok(submit(arena, b, batch(b, [defaultInput()], 'reset')))
  assert.equal(b.drill, false)
  assert.equal(b.run.player.z, 10)
  assert.equal(b.run.ticks, 0)
  assert.equal(a.generation, generation)
})

test('reconnecting during a strafe keeps the drill centred and in phase', () => {
  const arena = createArena()
  let seat = join(arena, 0)
  assert.ok(submit(arena, seat, batch(seat, [defaultInput()], 'drill')))
  for (const delay of [117, 6, 105, GRACE-1]) {
    advance(arena, 19)
    const before = structuredClone(seat.run)
    disconnect(arena, seat)
    advance(arena, delay)
    seat = join(arena, 0)
    assert.ok(seat.drill)
    assert.deepEqual(seat.run, before)
    for (let i = 0; i < 104; i++) {
      stepArena(arena)
      assert.ok(Math.abs(seat.run.player.x) < 1.4)
    }
  }
})

test('closing the bot shortcut changes target and travel time, leaving the recording alone', () => {
  const bot = newBot()
  for (let i = 1; i<=282; i++) stepBot(bot)
  assert.equal(bot.last, 141)
  assert.equal(bot.trips, 2)
  changeRoute(bot)
  assert.equal(bot.target, 2)
  let nearArch = false
  for (let t=1; t<=308; t++) {
    stepBot(bot)
    if (bot.player.z < -2.2) nearArch = true
    assert.equal(botState(bot, t).ghost.z, 2.8)
  }
  assert.ok(nearArch && bot.lastVia)
  assert.equal(bot.last, 308)
  assert.equal(bot.trips, 3)
  assert.equal(bot.replans, 1)
  changeRoute(bot)
  assert.equal(bot.target, bot.outer)
  assert.equal(bot.replans, 2)
})

test('a late join and a reset never interpolate from an old body or through empty space', () => {
  const arena = createArena()
  join(arena, 0)
  const start = snapshot(arena)
  advance(arena, 6)
  const seat = join(arena, 1)
  const joined = snapshot(arena)
  assert.equal(sampleAt([start,joined], 5.9).runners[1], null)
  assert.deepEqual(sampleAt([start,joined], 6).runners[1], joined.runners[1])
  advance(arena, 6)
  submit(arena, seat, batch(seat, [forward], 'drill'))
  const reset = snapshot(arena)
  assert.equal(sampleAt([joined,reset], 9).runners[1].z, 10)
  assert.equal(sampleAt([joined,reset], 12).runners[1].z, 5.3)
})

test('a missing snapshot widens the interpolation interval for both runner and bot', () => {
  const arena = createArena()
  join(arena, 0)
  const seat = join(arena, 1)
  submit(arena, seat, batch(seat, [forward], 'drill'))
  advance(arena, 18)
  const a = snapshot(arena)
  advance(arena, 12)
  const b = snapshot(arena)
  a.runners[1].yaw = Math.PI - .1
  b.runners[1].yaw = -Math.PI + .1
  const middle = sampleAt([a,b], 24)
  assert.equal(middle.mix, .5)
  assert.equal(middle.start, 18)
  assert.equal(middle.end, 30)
  assert.equal(middle.runners[1].yaw, Math.PI)
  assert.ok(Math.abs(middle.runners[1].x - (a.runners[1].x + b.runners[1].x)/2) < 1e-10)
  assert.ok(Math.abs(middle.bot.x - (a.bot.x + b.bot.x)/2) < 1e-10)
  assert.deepEqual(sampleAt([a,b], 31).bot, b.bot)
})

test('100 ms playback gives six distinct poses per interval, holds at starvation and rejects stale returns', () => {
  const arena = createArena()
  join(arena, 0)
  const seat = join(arena, 1)
  submit(arena, seat, batch(seat, [forward], 'drill'))
  const c = createClient(0, snapshot(arena), 0)
  const positions = new Set(), raw = new Set()
  const ms = t => t * 1000 / HZ
  playback(c, 0, 100)
  for (let t=1; t<=42; t++) {
    stepArena(arena)
    if (t % 6 === 0) accept(c, snapshot(arena), ms(t))
    const view = playback(c, ms(t), 100)
    if (t >= 12) assert.ok(Math.abs(view.tick - (t-12)) < 1e-9)
    if (t >= 30 && t < 36) {
      positions.add(view.runners[1].x)
      raw.add(c.latest.runners[1].x)
    }
  }
  assert.equal(positions.size, 6)
  assert.equal(raw.size, 1)
  assert.equal(c.holds, 0)
  assert.equal(playback(c, ms(65), 100).tick, 42)
  assert.equal(playback(c, ms(72), 100).tick, 42)
  assert.equal(c.holds, 1)
  assert.equal(accept(c, c.history[1], ms(75)), false)
  assert.equal(c.stale, 1)
  advance(arena, 36)
  accept(c, snapshot(arena), ms(78))
  assert.ok(playback(c, ms(78), 100).tick > 42)
  assert.ok(!c.holding)
})

test('more interpolation buffer absorbs noisy returns at the cost of older poses', () => {
  const arena = createArena()
  join(arena, 0, { rtt: 200, jitter: true, loss: true })
  const drill = join(arena, 1)
  submit(arena, drill, batch(drill, [defaultInput()], 'drill'))
  const views = [50, 150].map(ms => ({
    ms, client: createClient(0, snapshot(arena), 0), age: 0, last: 0,
  }))
  // Both clocks see exactly the same stream. Discard startup and observe
  // eight seconds, including four complete jitter and loss cycles.
  for (let t = 1; t <= HZ * 10; t++) {
    const now = t * 1000 / HZ
    stepArena(arena, (id, frame) => {
      if (id === 0) for (const v of views) accept(v.client, frame, now)
    })
    for (const v of views) {
      const sample = playback(v.client, now, v.ms)
      assert.ok(sample.tick >= v.last && sample.tick <= v.client.latest.tick)
      v.last = sample.tick
      if (t === HZ * 2) v.client.holds = 0
      if (t > HZ * 2) v.age += t - sample.tick
    }
  }
  const [short, long] = views
  assert.ok(short.client.holds > 0)
  assert.equal(long.client.holds, 0)
  assert.ok(long.age > short.age)
  assert.equal(short.client.latest.lost, 39)
  assert.equal(long.client.latest, short.client.latest)
})
