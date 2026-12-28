import { HZ, move } from './movement.js'
import { EVERY, MAX_LAG, tracks } from './race.js'

const motion = ({ x, y, z, vx, vy, vz, grounded }) => ({ x, y, z, vx, vy, vz, grounded })
export const gap = (a,b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

const count = n => Number.isSafeInteger(n) && n >= 0
const axes = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'stride']
const pose = p => typeof p?.grounded === 'boolean' && axes.every(key => Number.isFinite(p[key]))

// Reject an incompatible stream before it can move the camera, consume
// pending commands or put a bad sample into the interpolation history.
function checkFrame(frame, id, world) {
  if (!world || frame?.map !== world.id) throw Error('Unexpected map')
  const { runners, bot } = frame
  const validRunner = p => pose(p) && count(p.ack) && count(p.generation) &&
    count(p.ticks) && count(p.passed) && p.passed <= world.gates.length &&
    (p.finish === null || count(p.finish)) && typeof p.drill === 'boolean' &&
    count(p.rtt) && p.rtt <= MAX_LAG && count(p.skipped)
  if (!count(frame.tick) || (id !== 0 && id !== 1) ||
      !Array.isArray(runners) || runners.length !== 2 || !validRunner(runners[id]) ||
      (runners[1-id] !== null && !validRunner(runners[1-id])) ||
      !pose(bot) || !pose(bot.ghost) || !count(bot.ghost.lap) ||
      !count(bot.target) || bot.target >= world.pickups.length) throw Error('Invalid race snapshot')
}

export function createClient(id, frame, now) {
  const world = tracks.get(frame?.map)
  checkFrame(frame, id, world)
  const local = frame.runners[id]
  return {
    id, world, latest: frame, history: [frame], predicted: motion(local),
    seq: local.ack, pending: [], arrival: now, wait: null,
    replayed: 0, correction: 0, stale: 0, holds: 0, holding: false,
    cursor: null, delay: null, lastRender: now,
  }
}

export function predict(client, cmd, now) {
  const input = { ...cmd, yaw: cmd.yaw % (2 * Math.PI) }
  const seq = ++client.seq
  client.pending.push({ seq, input, now })
  if (!client.latest.runners[client.id].drill) move(client.predicted, input, client.world)
  return input
}

export function accept(client, frame, now) {
  const { latest, pending, id } = client
  checkFrame(frame, id, client.world)
  if (frame.tick <= latest.tick) {
    client.stale++
    return false
  }
  const local = frame.runners[id], previous = latest.runners[id]
  if (local.ack < previous.ack || local.ack > client.seq) throw Error('Invalid acknowledgement')
  while (pending.length && pending[0].seq <= local.ack) {
    const item = pending.shift()
    if (item.seq === local.ack) client.wait = now - item.now
  }
  const rebuilt = motion(local)
  if (!local.drill) {
    for (const item of pending) move(rebuilt, item.input, client.world)
  }
  client.replayed = local.drill ? 0 : pending.length
  client.correction = local.drill || local.generation !== previous.generation ? 0 : gap(client.predicted, rebuilt)
  client.predicted = rebuilt
  client.latest = frame
  client.arrival = now
  client.history.push(frame)
  if (client.history.length > 32) client.history.shift()
  return true
}

function between(a, b, t) {
  if (t >= 1) return b
  if (!a || !b || a.generation !== b.generation || a.lap !== b.lap || t <= 0) return a
  const p = { ...a }
  for (const key of ['x','y','z','vx','vy','vz','stride']) p[key] += (b[key] - a[key]) * t
  const angle = b.yaw - a.yaw
  p.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * t
  return p
}

// Interpolate by authoritative timestamps, including the longer interval
// around a lost update. Never blend across a new seat, respawn or ghost wrap.
export function sampleAt(history, tick) {
  const target = Math.min(history.at(-1).tick, Math.max(history[0].tick, tick))
  let i = history.length - 1
  while (i > 0 && history[i-1].tick >= target) i--
  const a = history[Math.max(0, i-1)], b = history[i]
  const mix = b === a ? 1 : (target - a.tick) / (b.tick - a.tick)
  if (a.players) {
    return { tick:target, players:a.players.map((p,i) => between(p,b.players[i],mix)) }
  }
  return {
    tick: target, start: a.tick, end: b.tick, mix,
    runners: a.runners.map((p, index) => between(p, b.runners[index], mix)),
    bot: between(a.bot, b.bot, mix), ghost: between(a.bot.ghost, b.bot.ghost, mix),
  }
}

// Advance a continuous playback clock between arrivals. Chase small phase
// errors gradually so jitter doesn't move a runner backwards. The only
// deliberate rewind is a user changing the buffer. Exhaustion holds the last
// sample instead of extrapolating through a wall.
export function playback(client, now, bufferMs) {
  const { history, latest, arrival } = client
  const dt = Math.max(0, now - client.lastRender) * HZ / 1000
  client.lastRender = now
  const delay = bufferMs * HZ / 1000
  const phase = Math.max(0, now - arrival) * HZ / 1000
  const target = latest.tick - delay + Math.min(phase, EVERY)
  let next = client.cursor
  if (next === null || client.delay !== delay) next = target
  else {
    const error = target - (next + dt)
    if (error > 2 * EVERY) next = target
    else next += dt * (1 + Math.max(-.1, Math.min(.1, error / 60)))
  }
  client.delay = delay
  const held = next > latest.tick && history.length > 1
  if (held && !client.holding) client.holds++
  client.holding = held
  client.cursor = Math.min(next, latest.tick)
  return sampleAt(history, client.cursor)
}
