import assert from 'node:assert/strict'
import test from 'node:test'
import { buildBsp, queryBsp } from '../src/bsp.js'
import { createPlayer, DT, move } from '../src/movement.js'
import { compare } from '../experiments/compare.js'
import { lap, corner } from '../experiments/routes.js'

for (const [name, commands] of Object.entries({ lap, corner })) {
  test(name + ' matches the full scan every tick with fewer box checks', () => {
    const { fullChecks, bspChecks } = compare(commands)
    assert.ok(bspChecks > 0 && bspChecks < fullChecks)
  })
}

// The floor spans X = 0. The outer walls force a split with boxes on both sides.
const floor = { min: [-6, -1, -2], max: [6, 0, 2] }
const left = { min: [-6, 0, -2], max: [-5, 2, 2] }
const right = { min: [5, 0, -2], max: [6, 2, 2] }

test('a straddling floor stays in the parent and is tested once per moving axis', () => {
  const tree = buildBsp([floor, left, right, { min: [3, 0, 0], max: [4, 2, 1] }])
  assert.deepEqual(tree.root.boxes, [floor])
  const p = createPlayer({ x: -1, y: 0, z: 0 })
  const query = move(p, { forward: 1 }, tree)
  assert.deepEqual(query.boxes, [floor, left])
  assert.equal(query.checks, 4) // Z and Y, no X motion
  assert.ok(p.grounded)
  const crossing = queryBsp(tree, 1, 0, -1, 0, 0)
  assert.equal(crossing.leaves.length, 2)
  assert.equal(crossing.boxes.filter(box => box === floor).length, 1)
})

for (const sign of [-1, 1]) {
  test('body overlaps the other leaf with centre still on X sign ' + sign, () => {
    const obstacle = { min: [sign < 0 ? .05 : -.2, 0, .37], max: [sign < 0 ? .2 : -.05, 2, .8] }
    const solids = [floor, left, right, obstacle]
    const tree = buildBsp(solids)
    assert.equal(tree.root.axis, 0)
    assert.equal(tree.root.split, 0)
    const p = createPlayer({ x: sign * .1, y: 0, z: 0 })
    p.grounded = false
    p.vz = 9
    const expected = { ...p }
    move(expected, {}, solids)
    const query = move(p, {}, tree)
    assert.equal(query.leaves.length, 2)
    assert.equal(p.x, sign * .1)
    assert.equal(p.z, .37 - .32)
    assert.equal(p.vz, 0)
    assert.deepEqual(p, expected)
  })
}

test('the proposed endpoint just touches a split and must include its far face', () => {
  const wall = { min: [0, 0, -1], max: [.2, 2, 1] }
  const tree = buildBsp([floor, left, right, wall])
  const p = createPlayer({ x: -.32 - 8 * DT, y: 0, z: 0 })
  p.vx = 8
  const query = move(p, { right: 1 }, tree)
  assert.equal(query.leaves.length, 2)
  assert.equal(p.x, -.32)
  assert.equal(p.vx, 0)
})
