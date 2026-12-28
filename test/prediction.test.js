import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession, stepSession, distance, INTERVAL, MAX_RTT, RTT_STEP } from '../src/prediction.js'
import { gateSolids, spawn } from '../src/course.js'
import { createPlayer, move, HZ } from '../src/movement.js'
import { lap, corner } from '../experiments/routes.js'

const forward = { forward: 1 }
const clean = { rtt: 200 }
const rough = { ...clean, loss: true, jitter: true }

function repeat(session, ticks, cmd = {}, link = clean) {
  for (let n = 0; n < ticks; n++) stepSession(session, cmd, link)
}

test('looking around before the first movement leaves the network at its initial state', () => {
  const s = createSession()
  repeat(s, 120, { yaw: 2 })
  assert.deepEqual(s, createSession())
  assert.notEqual(s.predicted, s.server.run.player)
  assert.notEqual(s.predicted, s.confirmed.player)
})

test('one snapshot per six commands at zero lag still gives a 20 Hz confirmed view', () => {
  const s = createSession()
  assert.equal(INTERVAL, 6)
  for (let t = 1; t <= HZ; t++) {
    stepSession(s, forward, { rtt: 0 })
    assert.deepEqual(s.predicted, s.server.run.player)
    assert.equal(s.accepted, t % 6 === 0)
    assert.equal(s.pending.length, t % 6)
    assert.equal(s.confirmed.ack, t - t % 6)
    assert.equal(s.replayed, 0)
    assert.equal(s.correction, 0)
  }
  assert.equal(s.received, 20)
})

test('200 ms round trip separates input delay, snapshot age and the replay window', () => {
  const s = createSession()
  repeat(s, 12, forward)
  assert.ok(s.predicted.z < spawn.z)
  assert.equal(s.server.run.player.z, spawn.z)
  stepSession(s, forward, clean)
  assert.equal(s.server.ack, 1)
  assert.ok(s.server.run.player.z < spawn.z)
  repeat(s, 16, forward)
  assert.equal(s.time, 29)
  assert.equal(s.confirmed.player.z, spawn.z)
  stepSession(s, forward, clean)
  assert.equal(s.confirmed.ack, 6)
  assert.ok(s.confirmed.player.z < spawn.z)
  repeat(s, 18, forward)
  assert.equal(s.time, 48)
  assert.equal(s.server.ack, 36)
  assert.equal(s.confirmed.tick, 36)
  assert.equal(s.confirmed.id, 6)
  assert.equal(s.confirmed.ack, 24)
  assert.equal(s.time - s.confirmed.tick, 12)
  assert.equal(s.replayed, 24)
  assert.deepEqual(s.pending.map(c => c.id), Array.from({ length: 24 }, (_, i) => 25 + i))
  assert.deepEqual([s.predicted, s.server.run.player, s.confirmed.player]
    .map(p => (spawn.z - p.z).toFixed(2)), ['2.58', '1.78', '0.98'])
  assert.equal(s.correction, 0)
  assert.equal(s.replay.length, 25)
  assert.equal(s.replay[0].input, null)
  assert.deepEqual(s.replay[0].player, s.confirmed.player)
  assert.deepEqual(s.replay[12].player, s.server.run.player)
  assert.deepEqual(s.replay[24].player, s.predicted)
  assert.equal(s.replay[24].input.id, 48)
  const frozen = { ...s.confirmed.player }
  const end = { ...s.predicted }
  repeat(s, 5, forward)
  assert.equal(s.time - s.confirmed.tick, 17)
  assert.deepEqual(s.confirmed.player, frozen)
  assert.deepEqual(s.replay.at(-1).player, end)
  assert.equal(s.pending.length, 29)
})

test('commands capture the original yaw and jump edge even if the caller reuses the object', () => {
  const s = createSession()
  const cmd = { jump: true, right: .5, yaw: .82 }
  stepSession(s, cmd, clean)
  Object.assign(cmd, { jump: false, right: 0, yaw: 0 })
  repeat(s, 12, cmd)
  const reference = createPlayer(spawn)
  move(reference, { jump: true, right: .5, yaw: .82 }, gateSolids)
  assert.deepEqual(s.server.run.player, reference)
  repeat(s, 180)
  assert.ok(s.predicted.grounded)
  assert.deepEqual(s.predicted, s.confirmed.player)
})

test('changing RTT under load preserves every queued input in order and rejects stale returns', () => {
  const s = createSession()
  const reference = createPlayer(spawn)
  const states = [{ ...reference }]
  let prior = 0
  for (const [i, cmd] of [...corner, ...Array(220).fill({})].entries()) {
    const rtt = i < 80 ? 600 : i < 130 ? 0 : i < 210 ? 300 : 50
    stepSession(s, cmd, { rtt })
    move(reference, cmd, gateSolids)
    states.push({ ...reference })
    assert.deepEqual(s.predicted, reference)
    assert.deepEqual(s.server.run.player, states[s.server.ack])
    assert.deepEqual(s.confirmed.player, states[s.confirmed.ack])
    assert.ok(s.confirmed.id >= prior)
    prior = s.confirmed.id
    assert.equal(s.correction, 0)
  }
  assert.ok(s.stale > 0)
  assert.deepEqual(s.confirmed.player, s.predicted)
})

test('an unexpected server push corrects exactly once after delivery and converges at rest', () => {
  const s = createSession()
  repeat(s, 48, forward)
  repeat(s, 132)
  s.pushQueued = true
  repeat(s, 17)
  assert.equal(s.predicted.x, 0)
  assert.equal(s.confirmed.player.x, 0)
  assert.ok(s.server.run.player.x > 0)
  stepSession(s, {}, clean)
  assert.equal(s.arrival, 198)
  assert.equal(s.confirmed.pushes, 1)
  assert.equal(s.replayed, 24)
  assert.ok(s.correction > .99 && s.correction < 1)
  assert.equal(s.correction, s.predicted.x)
  assert.ok(s.predicted.x > s.confirmed.player.x)
  for (let i = 0; i < 180; i++) {
    stepSession(s, {}, rough)
    if (s.accepted) assert.equal(s.correction, 0)
  }
  assert.deepEqual(s.predicted, s.server.run.player)
  assert.deepEqual(s.predicted, s.confirmed.player)
})

test('switching lag during a push accounts for every packet and settles after the last input', () => {
  const s = createSession()
  let corrections = 0
  for (let t = 1; t <= 12 * HZ; t++) {
    // Alternate long and short delays while moving. Let traffic continue
    // for the last three seconds with no more inputs or external impulses.
    const rtt = [600, 0, 250, 50, 400][Math.floor(t / 37) % 5]
    const cmd = t <= 9 * HZ ? { right: t % 120 < 60 ? .5 : -.5, jump: t % 127 === 0 } : {}
    if (t === 48 || t === 560 || t === 946) s.pushQueued = true
    const previous = s.confirmed
    stepSession(s, cmd, { ...rough, rtt })
    assert.ok(s.confirmed.id >= previous.id && s.confirmed.ack >= previous.ack)
    assert.equal(s.server.run.clock, s.server.ack)
    assert.equal(s.commands.length, t - s.server.ack)
    assert.equal(s.pending.length, t - s.confirmed.ack)
    assert.equal(s.received + s.dropped + s.stale + s.snapshots.length, Math.floor(t / INTERVAL))
    if (s.accepted && s.correction > 0) {
      assert.ok(s.confirmed.pushes > previous.pushes)
      corrections++
    }
  }
  assert.ok(s.stale > 0 && s.dropped > 0)
  assert.equal(s.confirmed.pushes, 3)
  assert.equal(corrections, 3)
  assert.deepEqual(s.predicted, s.server.run.player)
  assert.deepEqual(s.predicted, s.confirmed.player)
})

test('all lag settings preserve the route, gate receipts and a single finish despite jitter and loss', () => {
  for (let rtt = 0; rtt <= MAX_RTT; rtt += RTT_STEP) {
    const s = createSession()
    const deliveries = []
    const reference = createPlayer(spawn)
    for (const cmd of [...lap, ...Array(240).fill({})]) {
      stepSession(s, cmd, { ...rough, rtt })
      move(reference, cmd, gateSolids)
      assert.deepEqual(s.predicted, reference)
      assert.equal(s.correction, 0)
      deliveries.push(...s.confirmedEntries)
      assert.ok(s.pending.length < 100)
    }
    assert.deepEqual(deliveries.map(e => e.command), [153,385,666])
    assert.deepEqual(deliveries, s.server.entries)
    assert.equal(s.finishCount, 1)
    assert.equal(s.server.run.ticks, 666)
    assert.equal(s.dropped, Math.floor(s.time / 30))
    assert.ok(s.stale > 0)
    assert.equal(distance(s.predicted, s.confirmed.player), 0)
  }
})

test('a lost finish snapshot is recovered from the next update without duplicating effects', () => {
  const s = createSession()
  // Command 666 arrives at 690. Packet 115 would contain the finish.
  const link = { rtt: 400, loss: true }
  for (const cmd of lap) stepSession(s, cmd, link)
  repeat(s, 14, {}, link)
  assert.equal(s.server.entries.length, 3)
  assert.equal(s.confirmed.entries.length, 2)
  assert.equal(s.finishCount, 0)
  stepSession(s, {}, link)
  assert.equal(s.confirmed.id, 116)
  assert.deepEqual(s.confirmedEntries, [{ id: 'gate-03', command: 666, tick: 690 }])
  repeat(s, 90, {}, link)
  assert.equal(s.finishCount, 1)
  assert.equal(s.confirmedEntries.length, 0)
})

test('every inspected replay sample follows the original strafe and jump commands', () => {
  const s = createSession()
  const p = createPlayer(spawn)
  const poses = [{ ...p }]
  let jumps = 0
  for (const cmd of lap) {
    stepSession(s, cmd, { rtt: 400, loss: true, jitter: true })
    move(p, cmd, gateSolids)
    poses.push({ ...p })
    if (!s.accepted) continue
    for (const [i, step] of s.replay.entries()) {
      const id = s.confirmed.ack + i
      assert.equal(step.input?.id ?? s.confirmed.ack, id)
      assert.deepEqual(step.player, poses[id])
      if (step.input?.jump) jumps++
    }
  }
  assert.ok(jumps > 0)
})
