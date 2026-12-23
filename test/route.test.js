import assert from 'node:assert/strict'
import test from 'node:test'
import { newRun, tick } from '../src/simulation.js'

test('a forward run with strafes and two jumps reaches all three gates', () => {
  const run = newRun()
  // Hold W facing down the yard. Durations are ticks, jumps are single presses.
  function hold(ticks, { right = 0, jump = false } = {}) {
    for (let i = 0; i < ticks; i++) {
      tick(run, { forward: 1, right, jump: jump && i === 0, yaw: 0 })
    }
  }

  hold(160)
  assert.equal(run.passed, 1)

  hold(90, { right: -1 }) // A into the left lane
  hold(20)
  hold(125, { jump: true }) // Clear the first hurdle from about 2 m away
  assert.equal(run.passed, 2)

  hold(110, { right: 1 }) // D around the block
  hold(15)
  hold(55, { jump: true }) // Clear the second hurdle
  hold(80, { right: 1 })
  hold(40)
  assert.equal(run.passed, 3)

  assert.equal(run.ticks, 666, 'reference lap duration in ticks')
  const finishTime = run.ticks
  hold(10)
  assert.equal(run.ticks, finishTime)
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
