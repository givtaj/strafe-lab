import assert from 'node:assert/strict'
import test from 'node:test'
import { newRun, tick } from '../src/simulation.js'
import { corner, lap } from '../experiments/routes.js'

function replay(commands) {
  const run = newRun()
  let next = 0
  function advanceTo(end) {
    while (next < end) tick(run, commands[next++])
  }
  return { run, advanceTo }
}

test('a forward run with strafes and two jumps reaches all three gates', () => {
  const { run, advanceTo } = replay(lap)
  advanceTo(160)
  assert.equal(run.passed, 1)
  advanceTo(395)
  assert.equal(run.passed, 2)
  advanceTo(695)
  assert.equal(run.passed, 3)

  assert.equal(run.ticks, 666, 'reference lap duration in ticks')
  const finishTime = run.ticks
  advanceTo(lap.length)
  assert.equal(run.ticks, finishTime)
})

test('a diagonal jump slides along the clay block and lands in the corner', () => {
  const { run, advanceTo } = replay(corner)
  const p = run.player
  advanceTo(194)
  assert.ok(!p.grounded && p.vy > 0 && p.vx > 0)
  assert.equal(p.z, 1.32)
  assert.equal(p.vz, 0)
  const contactX = p.x

  advanceTo(229)
  assert.ok(!p.grounded && p.vy < 0 && p.x > contactX)
  assert.equal(p.vx, 0)
  assert.equal(p.x, 10.68)
  assert.equal(p.z, 1.32)

  advanceTo(corner.length)
  assert.ok(p.grounded)
  assert.equal(p.y, 0)
  assert.equal(p.vy, 0)
  assert.equal(p.x, 10.68)
  assert.equal(p.z, 1.32)
})

test('skipping the first gate or waiting inside it cannot score another', () => {
  const run = newRun()
  // Trigger boundary check in isolation, independent of the reference lap above.
  run.player.z = -14
  run.player.x = -5
  tick(run, { right: 1 })
  assert.equal(run.passed, 0)
  run.player.z = run.player.x = 0
  for (let i = 0; i < 120; i++) tick(run, {})
  assert.equal(run.passed, 1)
})
