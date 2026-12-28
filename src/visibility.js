import { cells, portals, walls } from './course.js'
import { EYE } from './movement.js'

function point(p, across) {
  return p.axis === 'x' ? [p.at, across] : [across, p.at]
}

// Is there a straight line through all these openings in plan view? A line
// through disjoint spans can slide and rotate until it touches two endpoints.
// Ignoring height and crossing order can only leave extra candidates.
export function possible(path) {
  if (path.length < 3) return true
  const spans = path.map(p => [point(p, p.lo), point(p, p.hi)])
  const ends = spans.flat()
  for (const [x, z] of ends) {
    for (const [u, v] of ends) {
      if (x === u && z === v) continue
      const side = ([a, b]) => (u - x) * (b - z) - (v - z) * (a - x)
      if (spans.every(([a, b]) => side(a) * side(b) <= 1e-8)) return true
    }
  }
  return false
}

// Switchback is a chain. Portal i joins cell i to i+1, in either direction.
export const pvs = cells.map((_, i) => cells.map((_, j) =>
  possible(portals.slice(Math.min(i, j), Math.max(i, j)))))

export function locate({ x, z }) {
  return cells.findIndex(c => x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1)
}

// The renderer and the CPU clipper use the same camera, including pitch.
export function camera({ x, y, z }, { yaw, pitch }, aspect) {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  const sin = Math.sin(pitch), cos = Math.cos(pitch)
  const f = 1 / Math.tan(36 * Math.PI / 180)
  return {
    eye: [x, y + EYE, z], right: [c, 0, s], up: [-s * sin, cos, c * sin],
    forward: [s * cos, sin, -c * cos], scale: [f / aspect, f],
  }
}

function project(cam, [x, z], y) {
  const dot = axis => (x - cam.eye[0]) * axis[0] + (y - cam.eye[1]) * axis[1] +
    (z - cam.eye[2]) * axis[2]
  return [dot(cam.right) * cam.scale[0], dot(cam.up) * cam.scale[1], dot(cam.forward)]
}

// Clip in homogeneous coordinates before dividing by depth. This handles
// looking across a doorway when some of its corners lie behind the camera.
function clip(polygon, distance) {
  const result = []
  let a = polygon.at(-1), da = distance(a)
  for (const b of polygon) {
    const db = distance(b)
    if ((da < 0) !== (db < 0)) {
      const t = da / (da - db)
      result.push(a.map((value, i) => value + t * (b[i] - value)))
    }
    if (db >= 0) result.push(b)
    a = b
    da = db
  }
  return result
}

function through(cam, portal, previous) {
  const a = point(portal, portal.lo), b = point(portal, portal.hi)
  let polygon = [project(cam, a, 0), project(cam, b, 0),
    project(cam, b, portal.top), project(cam, a, portal.top)]
  for (const plane of [
    ([x, , d]) => d + x, ([x, , d]) => d - x,
    ([, y, d]) => d + y, ([, y, d]) => d - y,
  ]) {
    polygon = clip(polygon, plane)
    if (!polygon.length) return null
  }
  polygon = polygon.map(([x, y, d]) => [x / d, y / d])
  // Pitch can turn a rectangular opening into a trapezoid on screen. Pass
  // the actual convex window down the chain so a sloping jamb still occludes.
  if (previous) {
    let [u, v] = previous.at(-1)
    for (const [a, b] of previous) {
      const dx = a - u, dy = b - v
      polygon = clip(polygon, ([x, y]) => dx * (y - v) - dy * (x - u))
      if (!polygon.length) return null
      u = a
      v = b
    }
  }
  // Either side of a portal can be the entrance. Keep the inside on the
  // left of each directed edge for the next round of clipping.
  let area = 0
  for (const [i, [x, y]] of polygon.entries()) {
    const [u, v] = polygon.at(i - 1)
    area += u*y - v*x
  }
  if (area < 0) polygon.reverse()
  return polygon
}

export function visibility(cam) {
  const source = locate({ x: cam.eye[0], z: cam.eye[2] })
  const potential = pvs[source]
  const view = cells.map((_, i) => i === source)
  const windows = []
  for (const direction of [-1, 1]) {
    let previous = null
    for (let next = source + direction; potential[next]; next += direction) {
      const index = direction > 0 ? next - 1 : next
      const portal = portals[index]
      const distance = cam.eye[portal.axis === 'x' ? 0 : 2] - portal.at
      // At the threshold the eye lies on the aperture. Admit both cells
      // without trying to project the point at the eye.
      if (Math.abs(distance) > .001) {
        const polygon = through(cam, portal, previous)
        if (!polygon) break
        windows.push({ index, polygon, depth: Math.abs(next - source) })
        previous = polygon
      }
      view[next] = true
    }
  }
  return { source, potential, view, windows }
}

// Project a cell's twelve actual edges for the optional X-ray overlay.
// Clip at the near plane before division, then let SVG crop the viewport.
// This diagnostic has no part in the portal or collision decisions.
export function wireframe(cam, cell) {
  const { x0, x1, z0, z1, height } = cell
  const corners = []
  for (const y of [0, height]) {
    for (const z of [z0,z1]) {
      for (const x of [x0,x1]) corners.push(project(cam, [x,z], y))
    }
  }
  const near = .045
  const screen = ([x,y,d]) => [x/d, y/d]
  function trim(a, b) {
    if (a[2] >= near) return screen(a)
    const t = (near - a[2]) / (b[2] - a[2])
    return screen(a.map((value, i) => value + t * (b[i] - value)))
  }
  const edges = []
  for (const [i,a] of corners.entries()) {
    for (const bit of [1,2,4]) {
      if (i & bit) continue
      const b = corners[i | bit]
      if (a[2] >= near || b[2] >= near) edges.push([trim(a,b), trim(b,a)])
    }
  }
  const middle = project(cam, [(x0+x1)/2, (z0+z1)/2], height/2)
  return { edges, centre: middle[2] >= near ? screen(middle) : null }
}

// An independent eye-level slice for the plan. Stop each ray at the first
// opaque wall. This illustration never controls which meshes get submitted.
const faces = walls.flat()
const corners = faces.flatMap(w => [point(w, w.lo), point(w, w.hi)])
export function sightFan({ eye: [x, y, z], right, forward, scale }) {
  const cos = Math.hypot(forward[0], forward[2])
  if (Math.abs(forward[1]) * scale[1] > cos) return []
  // Sample either side of every projected corner. A fixed angular step can
  // otherwise skip a thin sightline just as the far doorway comes into view.
  const limit = cos / scale[0]
  const slopes = new Set([-limit, 0, limit])
  for (const [u,v] of corners) {
    const depth = (u-x)*right[2] - (v-z)*right[0]
    if (depth <= 0) continue
    const side = ((u-x)*right[0] + (v-z)*right[2]) / depth
    if (Math.abs(side) > limit) continue
    slopes.add(Math.max(-limit, side-1e-7))
    slopes.add(Math.min(limit, side+1e-7))
  }
  const points = [[x, z]]
  for (const side of [...slopes].sort((a,b) => a-b)) {
    const dx = right[0] * side + right[2], dz = right[2] * side - right[0]
    let length = Infinity
    for (const wall of faces) {
      if (wall.bottom > y) continue
      const vertical = wall.axis === 'x'
      const speed = vertical ? dx : dz
      if (speed * wall.inward >= 0) continue
      const t = (wall.at - (vertical ? x : z)) / speed
      if (t <= 0 || t >= length) continue
      const hit = vertical ? z + t * dz : x + t * dx
      if (hit >= wall.lo && hit <= wall.hi) length = t
    }
    points.push([x + length * dx, z + length * dz])
  }
  return points
}
