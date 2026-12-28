import test from 'node:test'
import assert from 'node:assert/strict'
import { gates, gateSolids, solids, spawn } from '../src/course.js'
import { buildBsp } from '../src/bsp.js'
import { contains, createReceivers } from '../src/gates.js'
import { buildTriggers } from '../src/scene.js'
import { advance, newRun, tick } from '../src/simulation.js'
import { lap } from '../experiments/routes.js'

const forward = { forward: 1 }
const repeat = (n, cmd = {}) => Array(n).fill(cmd)
function execute(run, commands, world) {
  return commands.flatMap(cmd => {
    tick(run, cmd, world)
    return [...run.outbox]
  })
}

test('three distinct non-solid sensors test the feet, including jumps in the opening', () => {
  assert.deepEqual(gates.map(g => g.id), ['gate-01', 'gate-02', 'gate-03'])
  for (const { trigger } of gates) assert.ok(!solids.includes(trigger))
  const { trigger } = gates[0]
  assert.ok(contains(trigger, { x: 0, y: 0, z: .43 }))
  assert.ok(contains(trigger, { x: 0, y: 1.16, z: -.43 }))
  for (const p of [{x:2.4}, {x:-2.4}, {z:.431}, {z:-.431}, {y:3.7}, {y:-.01}]) {
    assert.ok(!contains(trigger, { x: 0, y: 0, z: 0, ...p }))
  }
})

test('the translucent grids end at the same planes as the detectors', () => {
  const mesh = buildTriggers()
  for (const [i, { trigger }] of gates.entries()) {
    const corners = new Set()
    for (let j = 0; j < mesh.length; j += 12) {
      if (mesh[j+9] !== 11+i) continue
      for (let a = 0; a < 3; a++) {
        assert.ok([trigger.min[a], trigger.max[a]].map(Math.fround).includes(mesh[j+a]))
      }
      corners.add(mesh.slice(j,j+3).join())
    }
    assert.equal(corners.size, 8)
  }
})

test('the reference lap emits three immutable entries at the original scoring ticks', () => {
  const run = newRun()
  const entries = execute(run, lap)
  assert.deepEqual(entries.map(m => [m.type,m.id,m.tick,m.next]), [
    ['gate.enter','gate-01',153,'gate-02'],
    ['gate.enter','gate-02',385,'gate-03'],
    ['gate.enter','gate-03',666,null],
  ])
  assert.ok(entries.every(Object.isFrozen))
  assert.ok(entries.every((m,i) => contains(gates[i].trigger, m)))
  assert.deepEqual(entries, execute(newRun(), lap, solids))
  assert.equal(run.clock, lap.length)
  assert.equal(run.ticks, 666)
})

test('all three lab gates can be reached at walking speed with just WASD', () => {
  const tree = buildBsp(gateSolids)
  const walk = [
    [390, {forward:.5}], [138, {right:-.5}], [390, {forward:.5}],
    [138, {right:.5}], [226, {forward:.5}], [108, {right:.5}], [195, {forward:.5}],
  ].flatMap(([ticks,cmd]) => [...repeat(ticks,cmd), ...repeat(70)])
  const run = newRun()
  const entries = execute(run, walk, tree)
  assert.deepEqual(entries.map(m => m.tick), [291,979,1963])
  assert.ok(entries.every(m => m.y === 0))
  assert.equal(run.ticks, 1963)
  assert.deepEqual(entries, execute(newRun(), walk, gateSolids))
  const race = execute(newRun('race'), walk, tree)
  assert.deepEqual(race.map(m => [m.id,m.tick]), entries.map(m => [m.id,m.tick]))
  assert.equal(race[2].next, 'gate-01')
})

test('stopping in 01, backing up and repeating the course still produces exactly three entries', () => {
  const run = newRun()
  const first = execute(run, [...repeat(143, forward), ...repeat(240)])
  assert.equal(run.inside, 'gate-01')
  assert.equal(run.dwell, 226)
  assert.equal(Math.hypot(run.player.vx, run.player.vz), 0)
  assert.equal(first.length, 1)
  const rest = execute(run, [...repeat(143, { forward: -1 }), ...repeat(100), ...lap])
  assert.deepEqual([...first,...rest].map(m => [m.id, m.tick]),
    [['gate-01',158], ['gate-02',1011], ['gate-03',1292]])
})

test('a spent gate explains a silent re-entry separately from its original message', () => {
  const run = newRun()
  const walk = { forward: .5 }
  const first = execute(run, [...repeat(345,walk), ...repeat(70)])
  assert.equal(first.length, 1)
  assert.equal(run.ignored, null)
  assert.equal(run.inside, null)
  assert.deepEqual(execute(run, repeat(100, { forward: -.5 })), [])
  assert.equal(run.ignored.id, 'gate-01')
  assert.equal(run.ignored.reason, 'spent')
  assert.ok(run.ignored.tick > first[0].tick)
  assert.equal(run.score, 1)
  assert.equal(run.passed, 1)
})

test('a later gate senses contact without sending, then a reverse entry into 01 scores', () => {
  const run = newRun()
  Object.assign(run.player, { x: -5, z: -14 })
  assert.deepEqual(execute(run, [forward, {}, {}]), [])
  assert.equal(run.inside, 'gate-02')
  assert.equal(run.dwell, 3)
  assert.deepEqual(run.ignored, { id: 'gate-02', tick: 1, reason: 'out of order' })
  Object.assign(run.player, { x: 0, z: -.45, vz: 5 })
  tick(run, {forward:-1})
  assert.equal(run.outbox[0].id, 'gate-01')
  assert.equal(run.outbox[0].tick, 4)
  assert.equal(run.ignored, null)
})

test('the HUD consumes entries immediately while lamps can hold and flush in order', () => {
  const feed = createReceivers()
  feed.hold(true)
  const run = newRun()
  const events = execute(run, lap)
  for (const message of events) feed.receive(message)
  assert.deepEqual(feed.hud, { passed: 3, score: 3, tick: 666 })
  assert.deepEqual(feed.lights, { passed: 0, tick: null, deliveredAt: null })
  assert.equal(feed.queued, 3)
  assert.equal(feed.history[0], events[2])
  feed.hold(false, run.clock)
  assert.equal(feed.queued, 0)
  assert.deepEqual(feed.lights, { passed: 3, tick: 666, deliveredAt: 705 })
  assert.equal(feed.history.length, 3)
  assert.equal(run.ticks, 666)
  const clean = createReceivers()
  assert.equal(clean.lights.passed, 0)
  assert.equal(clean.hud.score, 0)
  assert.deepEqual(clean.history, [])
})

test('a breakpoint stops exactly at entry during a long frame and drops leftover time', () => {
  const run = newRun()
  execute(run, lap.slice(0,149))
  const rest = advance(0, .1, () => {
    tick(run, forward)
    if (run.outbox.length) return false
  })
  assert.equal(run.clock, 153)
  assert.equal(run.inside, 'gate-01')
  assert.equal(rest, 0)
  assert.deepEqual(execute(run, repeat(12,forward)), [])
})

for (const [mode, wait] of [['round',1920], ['race',240]]) {
  test(mode + ' records the first tick of permitted movement after elimination', () => {
    const run = newRun(mode)
    tick(run, {eliminate:true,forward:1})
    assert.equal(run.outbox[0].type, 'player.out')
    const messages = execute(run, repeat(wait - 1,forward))
    assert.deepEqual(messages.map(m => m.type), mode === 'round' ? ['round.freeze'] : [])
    assert.equal(run.player.z, spawn.z)
    assert.equal(run.player.vz, 0)
    tick(run, forward)
    assert.deepEqual(run.outbox, [{type:'move.enabled', tick:wait+1, wait}])
    assert.ok(run.player.z < spawn.z)
    assert.equal(run.phase, 'live')
  })
}

test('the timed objective resets on deadline, while a pickup race continues across laps', () => {
  const team = newRun('round')
  const feed = createReceivers()
  const messages = execute(team, [...lap.slice(0,160), ...repeat(1281)])
  assert.deepEqual(messages.map(m => m.type), ['gate.enter','round.freeze'])
  messages.forEach(feed.receive)
  assert.equal(feed.hud.passed, 0)
  assert.equal(feed.lights.passed, 0)
  assert.equal(team.phase, 'freeze')
  assert.equal(team.passed, 0)
  const race = newRun('race')
  const lapEvents = execute(race, lap)
  assert.equal(lapEvents[2].next, 'gate-01')
  assert.equal(race.score, 3)
  assert.equal(race.passed, 0)
  tick(race, {eliminate:true})
  const after = execute(race, [...repeat(239), ...lap])
  assert.equal(after.at(-1).score, 6)
  assert.equal(race.phase, 'live')
})

test('late elimination shortens the team wait only and held lights apply a round reset in order', () => {
  const world = buildBsp(gateSolids)
  for (const mode of ['round', 'race']) {
    const run = newRun(mode)
    const feed = createReceivers()
    feed.hold(true)
    const enter = execute(run, repeat(291, { forward: .5 }), world)
    enter.forEach(feed.receive)
    assert.equal(feed.hud.passed, 1)
    const [out] = execute(run, [{ eliminate: true }], world)
    const wait = mode === 'round' ? 1629 : 240
    assert.equal(out.enabledAt, out.tick + wait)
    const updates = execute(run, repeat(wait, { forward: .5 }), world)
    updates.forEach(feed.receive)
    assert.equal(updates.at(-1).wait, wait)
    assert.equal(run.clock, out.enabledAt)
    assert.ok(run.player.z < spawn.z)
    assert.equal(run.inside, null)
    assert.equal(feed.hud.passed, mode === 'round' ? 0 : 1)
    assert.equal(feed.queued, mode === 'round' ? 2 : 1)
    feed.hold(false, run.clock)
    assert.equal(feed.lights.passed, feed.hud.passed)
    assert.equal(feed.lights.tick, mode === 'round' ? 1441 : 291)
    assert.equal(feed.lights.deliveredAt, run.clock)
  }
})
