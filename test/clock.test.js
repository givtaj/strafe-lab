import test from 'node:test'
import assert from 'node:assert/strict'
import { advance, newRun, tick } from '../src/simulation.js'
import { HZ } from '../src/movement.js'

test('simulation time is independent of render frequency', () => {
  for (const fps of [30, 60, 75, 120, 144, 240]) {
    const run = newRun()
    let remainder = 0
    for (let frame = 0; frame < fps; frame++) {
      remainder = advance(remainder, 1/fps, () => tick(run, { forward: 1 }))
    }
    assert.equal(run.ticks, HZ)
    assert.ok(remainder < 1e-10)
  }
})

test('timer waits for input and the clock bounds catch-up work', () => {
  const run = newRun()
  tick(run, { yaw: 1.5 })
  assert.equal(run.ticks, 0)
  advance(0, 7, () => tick(run, { right: 1 }))
  assert.equal(run.ticks, 12)
})
