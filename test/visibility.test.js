import test from 'node:test'
import assert from 'node:assert/strict'
import { cells, portals, walkSpawn, walkSolids } from '../src/course.js'
import { buildBsp } from '../src/bsp.js'
import { createPlayer, move } from '../src/movement.js'
import { camera, locate, possible, pvs, sightFan, visibility, wireframe } from '../src/visibility.js'
import { buildSwitchback } from '../src/switchback.js'

const pose = (x, z, yaw = 0, pitch = 0, aspect = 16/9, y = 0) =>
  camera({ x, y, z }, { yaw, pitch }, aspect)
const ids = flags => flags.flatMap((v, i) => v ? cells[i].id : []).join('')

test('the two narrow passages exclude the far room in both directions', () => {
  assert.deepEqual(pvs.map(ids), ['A1B2', 'A1B2C', 'A1B2C', 'A1B2C', '1B2C'])
  assert.equal(possible(portals), false)
  // Replacing the bend with straight, aligned openings admits the full path.
  assert.ok(possible(portals.map((p, i) => ({ ...p, at: 4 - 4*i, axis: 'z' }))))
})

test('the frustum narrows through successive openings as the camera walks and turns', () => {
  assert.equal(ids(visibility(pose(0, 11)).view), 'A1B')
  assert.equal(ids(visibility(pose(0, 11, Math.PI)).view), 'A')
  assert.equal(ids(visibility(pose(0, 11, 0, 1.3)).view), 'A')
  assert.equal(ids(visibility(pose(0, -6)).view), 'B')
  assert.equal(ids(visibility(pose(0, -6, Math.PI/2)).view), 'B2C')
  assert.equal(ids(visibility(pose(0, -6, Math.PI)).view), 'A1B')
  assert.equal(ids(visibility(pose(16, -6, -Math.PI/2)).view), 'B2C')
  // An oblique view reaches the near opening but misses the far one.
  assert.equal(ids(visibility(pose(5, 5, -Math.PI/2)).view), 'A1')
})

test('thresholds retain both adjoining meshes and projected windows stay within the screen', () => {
  for (const [i, p] of portals.entries()) {
    for (const delta of [-.0001, 0, .0001]) {
      const across = (p.hi + p.lo) / 2
      const x = p.axis === 'x' ? p.at + delta : across
      const z = p.axis === 'z' ? p.at + delta : across
      for (const yaw of [0, Math.PI/2, Math.PI, -Math.PI/2]) {
        const { view, windows } = visibility(pose(x, z, yaw, .3))
        assert.ok(view[i] && view[i+1])
        for (const { polygon } of windows) {
          for (const n of polygon.flat()) assert.ok(Math.abs(n) <= 1 + 1e-8)
        }
      }
    }
  }
})

test('a keyboard walk crosses both passages and returns with full-scan collision parity', () => {
  const tree = buildBsp(walkSolids)
  const p = createPlayer(walkSpawn), reference = createPlayer(walkSpawn)
  const visited = []
  function hold(count, cmd) {
    for (let i = 0; i < count; i++) {
      move(p, cmd, tree)
      move(reference, cmd, walkSolids)
      assert.deepEqual(p, reference)
      const id = cells[locate(p)].id
      if (visited.at(-1) !== id) visited.push(id)
    }
  }
  for (const [ticks, cmd] of [[500, {forward:.5}], [470, {right:.5}],
    [470, {right:-.5}], [500, {forward:-.5}]]) {
    hold(ticks, cmd)
    hold(70, {})
  }
  assert.equal(visited.join(''), 'A1B2C2B1A')
  assert.ok(Math.hypot(p.x, p.z - walkSpawn.z) < 1e-10)
})

test('walking away from the aperture meets the solid return, even looking away', () => {
  const p = createPlayer(walkSpawn)
  for (let i = 0; i < 100; i++) move(p, { right: .5 }, walkSolids)
  for (let i = 0; i < 300; i++) move(p, { forward: -.5, yaw: Math.PI }, walkSolids)
  assert.equal(p.z, 4.32)
  assert.equal(p.vz, 0)
  assert.equal(locate(p), 0)
})

test('the plan slice stops on opaque faces and vanishes when looking above the horizon', () => {
  const rays = sightFan(pose(0, 11))
  assert.ok(rays.some(([x,z]) => x === 0 && z === -12))
  assert.equal(rays[1][0], -6) // left edge of the wide view reaches A's side wall
  assert.ok(rays.some(([x,z]) => Math.abs(x - 1.6) < .00001 && z === 4))
  assert.deepEqual(sightFan(pose(0, 11, 0, 1.2)), [])
})

test('the map resolves a sliver of B immediately before its portal closes', () => {
  // At (2.4, 5) both opposite jambs lie on the same line.
  for (const offset of [-.0001, .0001]) {
    const cam = pose(2.4 + offset, 5, -.8)
    const intoB = sightFan(cam).some(([,z]) => z < -.00001)
    assert.equal(intoB, offset < 0)
    assert.equal(visibility(cam).view[2], intoB)
  }
})

test('a pitched peek clips the far opening to the sloping jamb of the near one', () => {
  // From a walk in Chrome. The screen-space rectangles overlap, but the
  // first projected doorway slopes away from the second at this angle.
  const z = 5.6452, yaw = -.425, pitch = -.075
  const closed = visibility(pose(2.9664, z, yaw, pitch))
  assert.equal(ids(closed.view), 'A1')
  assert.equal(closed.windows.length, 1)
  const open = visibility(pose(2.89, z, yaw, pitch))
  assert.equal(ids(open.view), 'A1B')
  const [first, second] = open.windows
  assert.deepEqual([first.depth, second.depth], [1,2])
  for (const [x,y] of second.polygon) {
    for (const [i,[u,v]] of first.polygon.entries()) {
      const [a,b] = first.polygon[(i + 1) % first.polygon.length]
      assert.ok((a-u)*(y-v) - (b-v)*(x-u) >= -1e-8)
    }
  }
})

test('X-ray projects hidden cell bounds and clips lines crossing the eye plane', () => {
  const c = cells[4]
  const facing = wireframe(pose(0, 11, Math.atan2(16, 17)), c)
  assert.equal(facing.edges.length, 12)
  assert.ok(Math.abs(facing.centre[0]) < 1e-8)
  assert.deepEqual(wireframe(pose(0, 11, Math.PI), c), { edges: [], centre: null })
  const side = wireframe(pose(0, -6), c)
  assert.equal(side.centre, null)
  assert.equal(side.edges.length, 8)
  assert.ok(side.edges.flat(2).every(Number.isFinite))
})

test('every mesh range fits its own cell, including trim, signs and lights', () => {
  const { mesh, ranges } = buildSwitchback()
  assert.equal(ranges.length, cells.length)
  let end = 0
  for (const [i, { first, count }] of ranges.entries()) {
    assert.equal(first, end)
    assert.ok(count > 0 && count % 3 === 0)
    end = first + count
    const { x0, x1, z0, z1, height } = cells[i]
    const eps = 1e-6 // float32 vertices
    for (let j = first * 12; j < end * 12; j += 12) {
      const x = mesh[j], y = mesh[j+1], z = mesh[j+2]
      assert.ok(x >= x0 - eps && x <= x1 + eps)
      assert.ok(y >= -eps && y <= height + eps)
      assert.ok(z >= z0 - eps && z <= z1 + eps)
    }
  }
  assert.equal(end * 12, mesh.length)
})

// Independent reference. A view ray entering a cell before hitting a solid
// requires that cell. Conservative extra draws between sampled rays are OK.
function entry(origin, ray, { min, max }) {
  let enter = 0, exit = Infinity
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ray[i]) < 1e-12) {
      if (origin[i] < min[i] || origin[i] > max[i]) return Infinity
      continue
    }
    const a = (min[i] - origin[i]) / ray[i], b = (max[i] - origin[i]) / ray[i]
    enter = Math.max(enter, Math.min(a,b))
    exit = Math.min(exit, Math.max(a,b))
    if (exit <= enter) return Infinity
  }
  return enter
}

test('screen rays never enter a skipped cell before the first wall', () => {
  const volumes = cells.map(c => ({ min: [c.x0, 0, c.z0], max: [c.x1, c.height, c.z1] }))
  const spots = [[0,11], [-3.6,5.2], [1.2,4.002], [1.2,3.998], [0,1.5], [0,-6],
    [5.998,-4.8], [6.002,-4.8], [8,-6], [10.002,-7], [16,-6]]
  for (const [x,z] of spots) {
    for (let n = 0; n < 16; n++) {
      for (const [pitch, aspect, y] of [[0,16/9,0], [.45,.65,0], [-.63,2.5,1.16]]) {
        const cam = pose(x, z, n * Math.PI/8, pitch, aspect, y)
        const { view } = visibility(cam)
        const { eye, right, forward, up, scale } = cam
        for (const u of [-.999, -.6, 0, .6, .999]) {
          for (const v of [-.999, -.4, 0, .4, .999]) {
            const ray = forward.map((f,i) => f + u*right[i]/scale[0] + v*up[i]/scale[1])
            const wall = Math.min(...walkSolids.map(box => entry(eye, ray, box)))
            assert.ok(Number.isFinite(wall))
            for (let i = 0; i < view.length; i++) {
              if (!view[i] && entry(eye, ray, volumes[i]) < wall - 1e-7) {
                assert.fail('Culled ' + cells[i].id + ' on ray ' + ray + ' from ' + eye)
              }
            }
          }
        }
      }
    }
  }
})
