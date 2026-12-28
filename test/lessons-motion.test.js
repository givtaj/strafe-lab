import assert from 'node:assert/strict'
import test from 'node:test'
import { flight } from '../src/steering.js'
import { positions } from '../src/latency.js'

test('a directional target leaves existing forward momentum intact', () => {
  const straight = { x: 4.8, y: 0, speed: 8 }
  assert.deepEqual(flight(0, 0, 0.6), straight)
  assert.deepEqual(flight(1, 0, 0.6), straight)
  assert.deepEqual(flight(0, 60, 0.6), straight)
  const diagonal = flight(1, 60, 0.6)
  assert.ok(diagonal.y > 0 && diagonal.speed > 8)
})

test('sideways input reaches the low target early while gradual gain continues', () => {
  const quick = flight(0, 90, 0.6)
  assert.equal(quick.speed, flight(0, 90, 0.05).speed)
  assert.ok(Math.abs(quick.y - 0.92) < 1e-12)
  const gradual = flight(1, 90, 0.6)
  assert.ok(gradual.speed > flight(1, 90, 0.5).speed)
  assert.ok(Math.abs(gradual.y - 1.44) < 1e-12)
  assert.equal(quick.x, gradual.x)
})

test('prediction changes only the displayed position and response delay', () => {
  assert.deepEqual(positions(false, 0), positions(true, 0))
  assert.deepEqual(positions(false, 200), {
    response: 200, displayed: 1.6, server: 2.4, confirmed: 1.6,
  })
  assert.deepEqual(positions(true, 200), {
    response: 0, displayed: 3.2, server: 2.4, confirmed: 1.6,
  })
})
