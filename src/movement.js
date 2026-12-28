import { queryBsp } from './bsp.js'

// Metres, seconds, Y up. The player's origin is the centre of their feet.
export const HZ = 120
export const DT = 1 / HZ
export const EYE = 1.6

const RADIUS = 0.32
const HEIGHT = 1.8
const RUN_SPEED = 8
export const AIR_LIMIT = 9.5
const GROUND_ACCEL = 68
const AIR_ACCEL = 12
const FRICTION = 6
const STOP_SPEED = 2
const GRAVITY = 23
const JUMP_SPEED = 7.4

export function createPlayer({ x, y, z }) {
  return { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true }
}

// Expand each solid by the player's extents, then sweep the feet as a point.
// Strict overlap on the other axes lets the player slide along a touching face.
const POS = ['x', 'y', 'z']
const VEL = ['vx', 'vy', 'vz']
const ABOVE = [RADIUS, HEIGHT, RADIUS]
const BELOW = [RADIUS, 0, RADIUS]

function overlaps(player, box, axis) {
  const at = player[POS[axis]]
  return at > box.min[axis] - ABOVE[axis] && at < box.max[axis] + BELOW[axis]
}

function sweep(player, query, axis) {
  const speed = player[VEL[axis]]
  if (!speed) return false
  query.checks += query.boxes.length
  const start = player[POS[axis]]
  let end = start + speed * DT
  let hit = false
  for (const box of query.boxes) {
    if (!overlaps(player, box, (axis + 1) % 3) || !overlaps(player, box, (axis + 2) % 3)) continue
    const face = speed > 0 ? box.min[axis] - ABOVE[axis] : box.max[axis] + BELOW[axis]
    if (speed > 0 ? start <= face && end >= face : start >= face && end <= face) {
      end = face
      hit = true
    }
  }
  player[POS[axis]] = end
  if (hit) player[VEL[axis]] = 0
  return hit
}

// The unclipped horizontal sweep encloses every possible X, Z and Y sub-step.
// A plain list keeps the original full scan available as a reference.
export function candidates(player, world) {
  if (Array.isArray(world)) return { boxes: world, leaves: [] }
  const { x, z, vx, vz } = player
  return queryBsp(world, x, z, x + vx * DT, z + vz * DT, RADIUS)
}

// Advance one command. Jump is a press edge and positive yaw turns right.
export function move(player, { forward = 0, right = 0, jump = false, yaw = 0 }, world) {
  if (jump && player.grounded) {
    player.vy = JUMP_SPEED
    player.grounded = false
  }
  if (player.grounded) {
    const speed = Math.hypot(player.vx, player.vz)
    if (speed > 0) {
      const drop = Math.max(speed, STOP_SPEED) * FRICTION * DT
      const scale = Math.max(0, 1 - drop / speed)
      player.vx *= scale
      player.vz *= scale
    }
  }

  const input = Math.hypot(forward, right)
  if (input > 0) {
    const sin = Math.sin(yaw)
    const cos = Math.cos(yaw)
    const dx = (forward * sin + right * cos) / input
    const dz = (right * sin - forward * cos) / input
    // Accelerate along the requested direction, preserving lateral momentum.
    const along = player.vx * dx + player.vz * dz
    const remaining = RUN_SPEED * Math.min(input, 1) - along
    const accel = player.grounded ? GROUND_ACCEL : AIR_ACCEL
    const gain = Math.min(accel * DT, Math.max(0, remaining))
    player.vx += dx * gain
    player.vz += dz * gain
  }

  const speed = Math.hypot(player.vx, player.vz)
  const limit = player.grounded ? RUN_SPEED : AIR_LIMIT
  if (speed > limit) {
    player.vx *= limit / speed
    player.vz *= limit / speed
  }

  const query = candidates(player, world)
  query.checks = 0
  sweep(player, query, 0)
  sweep(player, query, 2)
  // Apply gravity even when standing so walking off an edge clears support.
  player.vy -= GRAVITY * DT
  const falling = player.vy < 0
  player.grounded = sweep(player, query, 1) && falling
  if (player.grounded && world.pads?.length) {
    const pad = world.pads.find(p => p.y === player.y &&
      (player.x-p.x)**2 + (player.z-p.z)**2 <= p.radius**2)
    if (pad) {
      // Gravity runs before each displacement. Aim just inside the landing
      // plane to make the last sweep unambiguous at floating-point precision.
      const time = pad.ticks * DT
      player.vx = (pad.targetX-player.x) / time
      player.vz = (pad.targetZ-player.z) / time
      player.vy = (pad.rise-.001) / time + GRAVITY * (time+DT) / 2
      player.grounded = false
      query.launch = pad
    }
  }
  return query
}
