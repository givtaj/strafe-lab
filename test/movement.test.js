import assert from 'node:assert/strict'
import test from 'node:test'
import { createPlayer, DT, HZ, move } from '../src/movement.js'

const floor = { min: [-100, -1, -100], max: [100, 0, 100] }
const spawn = () => createPlayer({ x: 0, y: 0, z: 0 })
const speed = p => Math.hypot(p.vx, p.vz)

function advance(p, ticks, command, solids = [floor]) {
  for (let i = 0; i < ticks; i++) move(p, command, solids)
}

test('replaying the same commands gives identical positions and velocities every tick', () => {
  const commands = Array.from({ length: 3 * HZ }, (_, i) => ({
    forward: i < 180 ? 1 : -1,
    right: i % 60 < 30 ? 1 : 0,
    jump: i === 60 || i === 175,
    yaw: i * DT,
  }))
  function replay() {
    const p = spawn()
    return commands.map(command => {
      move(p, command, [floor])
      return { ...p }
    })
  }
  assert.deepEqual(replay(), replay())
})

test('ground acceleration, speed bound, diagonal normalisation and friction', () => {
  for (const right of [-1, 0, 1]) {
    const p = spawn()
    const command = { forward: 1, right }
    move(p, command, [floor])
    assert.ok(speed(p) > 0 && speed(p) < 1)
    for (let i = 0; i < HZ; i++) {
      move(p, command, [floor])
      assert.ok(speed(p) <= 8 + 1e-10)
      assert.ok(p.grounded)
    }
    assert.ok(Math.abs(speed(p) - 8) < 1e-10)
    assert.ok(Math.abs(p.x + p.z * right) < 1e-10)
    advance(p, HZ, {})
    assert.equal(speed(p), 0)
  }
})

test('positive yaw rotates forward towards +X and right towards +Z', () => {
  const p = spawn()
  advance(p, HZ, { forward: 1, yaw: Math.PI / 2 })
  assert.ok(p.x > 7 && Math.abs(p.z) < 1e-10)
  advance(p, HZ, { right: 1, yaw: Math.PI / 2 })
  assert.ok(p.z > 6 && Math.abs(p.vx) < 0.1)
})

test('one jump has a bounded apex, ignores airborne jump presses, and lands flush', () => {
  const p = spawn()
  advance(p, HZ, { forward: 1 })
  const start = p.z
  let apex = 0
  for (let i = 0; i < HZ; i++) {
    move(p, { jump: i === 0 || i === 30 }, [floor])
    if (i === 0) assert.ok(p.vy > 0 && !p.grounded)
    apex = Math.max(apex, p.y)
    if (p.grounded) break
  }
  assert.ok(apex > 1.14 && apex < 1.17)
  assert.ok(start - p.z > 5 && start - p.z < 5.2)
  assert.ok(p.grounded)
  assert.equal(p.y, 0)
  assert.equal(p.vy, 0)
})

test('air strafing preserves initial momentum, adds speed, and respects the cap', () => {
  const p = spawn()
  advance(p, HZ, { forward: 1 })
  move(p, { jump: true, right: 1 }, [floor])
  assert.equal(p.vz, -8)
  assert.ok(p.vx > 0 && p.vx < 0.2)
  for (let i = 0; i < 65; i++) {
    move(p, { right: 1 }, [floor])
    assert.ok(speed(p) <= 9.5 + 1e-10)
  }
  assert.ok(speed(p) > 9.49)
})

test('wall collision drops only the blocked component and stops at corners', () => {
  const east = { min: [2, 0, -20], max: [2.05, 4, 20] }
  const north = { min: [-20, 0, -5.05], max: [20, 4, -5] }
  const p = spawn()
  advance(p, 60, { forward: 1, right: 1 }, [floor, east, north])
  assert.equal(p.x, 2 - 0.32)
  assert.equal(p.vx, 0)
  assert.ok(p.vz < 0)
  advance(p, HZ, { forward: 1, right: 1 }, [floor, east, north])
  assert.equal(p.z, -5 + 0.32)
  assert.equal(speed(p), 0)
  assert.ok(p.grounded)
})

test('hitting a ceiling clears upward velocity without grounding', () => {
  const ceiling = { min: [-2, 2.25, -2], max: [2, 3, 2] }
  const p = spawn()
  move(p, { jump: true }, [floor, ceiling])
  for (let i = 0; i < 20 && p.vy > 0; i++) move(p, {}, [floor, ceiling])
  assert.equal(p.y, 2.25 - 1.8)
  assert.equal(p.vy, 0)
  assert.equal(p.grounded, false)
  advance(p, HZ, {}, [floor, ceiling])
  assert.ok(p.grounded)
  assert.equal(p.y, 0)
})

test('jump onto a box, walk off the lip, then land on the lower floor', () => {
  const platform = { min: [-2, 0, -7], max: [2, 0.9, -2] }
  const solids = [floor, platform]
  const p = spawn()
  p.vz = -8
  move(p, { jump: true }, solids)
  advance(p, 75, { forward: 1 }, solids)
  assert.ok(p.grounded)
  assert.equal(p.y, 0.9)
  for (let i = 0; i < HZ && p.grounded; i++) move(p, { forward: 1 }, solids)
  assert.ok(p.z <= -7 - 0.32 && p.z > -7 - 0.32 - 8 * DT)
  assert.ok(!p.grounded && p.vy < 0)
  advance(p, HZ, {}, solids)
  assert.ok(p.grounded)
  assert.equal(p.y, 0)
})

test('a large downward sweep lands on the closest top face in either box order', () => {
  const shelf = { min: [-1, 1.99, -1], max: [1, 2, 1] }
  for (const solids of [[floor, shelf], [shelf, floor]]) {
    const p = createPlayer({ x: 0, y: 3, z: 0 })
    p.grounded = false
    p.vy = -4 / DT
    move(p, {}, solids)
    assert.equal(p.y, 2)
    assert.ok(p.grounded)
  }
})
