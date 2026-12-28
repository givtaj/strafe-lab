import { buildBsp } from './bsp.js'
import { gateSolids, gates, spawn } from './course.js'
import { HZ, createPlayer, move } from './movement.js'
import { newRun, tick } from './simulation.js'

// A shared clock lets us inspect both endpoints in one process. Only delivered
// commands reach the authority. Only accepted snapshots feed the predictor.
export const SNAPSHOT_HZ = 20
export const INTERVAL = HZ / SNAPSHOT_HZ
export const MAX_RTT = 600
export const RTT_STEP = 50
const world = buildBsp(gateSolids)

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

function snapshot(server, time) {
  return {
    id: time / INTERVAL, tick: time, ack: server.ack,
    player: { ...server.run.player },
    entries: server.entries.slice(), pushes: server.pushes,
  }
}

export function createSession() {
  const server = { run: newRun(), ack: 0, entries: [], pushes: 0 }
  return {
    time: 0, server, predicted: createPlayer(spawn), pending: [],
    commands: [], snapshots: [], pushQueued: false,
    confirmed: snapshot(server, 0), arrival: 0, replayed: 0, correction: 0,
    // Keep only the most recent reconstruction for the paused inspector.
    replay: [],
    received: 0, dropped: 0, stale: 0, lastDrop: null, finishCount: 0,
    // These are observations from the current tick, including catch-up ticks.
    accepted: false, confirmedEntries: [],
  }
}

function predict(session, cmd, delay) {
  const { time, predicted, pending, commands } = session
  const { forward = 0, right = 0, jump = false, yaw = 0 } = cmd
  const input = { id: time, forward, right, jump, yaw }
  pending.push(input)
  commands.push({ input, due: time + delay })
  move(predicted, input, world)
}

function processCommands(session) {
  const { server, commands, time } = session
  const { run } = server
  // Reliable FIFO. Changing lag never retimes a command already in flight.
  // Lowering lag can leave a batch ready together. Each still costs one step.
  while (commands.length && commands[0].due <= time) {
    const { input } = commands.shift()
    if (session.pushQueued) {
      // A server-side impulse perpendicular to the command's heading.
      // Neither the input nor the client's replay contains this impulse.
      run.player.vx += 8 * Math.cos(input.yaw)
      run.player.vz += 8 * Math.sin(input.yaw)
      session.pushQueued = false
      server.pushes++
    }
    tick(run, input, world)
    server.ack = input.id
    for (const event of run.outbox) {
      if (event.type === 'gate.enter') {
        server.entries.push({ id: event.id, command: input.id, tick: time })
      }
    }
  }
}

// Reproducible variation on the return path, independent of render rate.
function jitter(id) {
  const sample = Math.imul(id, 0x9e3779b1)
  return ((sample ^ (sample >>> 16)) >>> 0) % 13 - 6
}

function sendSnapshot(session, delay, link) {
  const { server, time } = session
  const packet = snapshot(server, time)
  if (link.loss && packet.id % 5 === 0) {
    session.dropped++
    session.lastDrop = time
    return
  }
  const travel = Math.max(0, delay + (link.jitter ? jitter(packet.id) : 0))
  session.snapshots.push({ packet, due: time + travel })
}

function reconcile(session, packet) {
  const { pending, predicted, confirmed } = session
  if (packet.id <= confirmed.id) {
    session.stale++
    return
  }
  // Recover every newly confirmed gate even if its first snapshot was lost.
  // Never run gameplay effects when replaying speculative movement.
  const entries = packet.entries.slice(confirmed.entries.length)
  session.confirmedEntries.push(...entries)
  if (confirmed.entries.length < gates.length && packet.entries.length === gates.length) {
    session.finishCount++
  }
  while (pending.length && pending[0].id <= packet.ack) pending.shift()
  const restored = { ...packet.player }
  session.replay = [{ player: packet.player, input: null }]
  for (const input of pending) {
    move(restored, input, world)
    session.replay.push({ player: { ...restored }, input })
  }
  session.correction = distance(predicted, restored)
  Object.assign(predicted, restored)
  session.confirmed = packet
  session.arrival = session.time
  session.replayed = pending.length
  session.received++
  session.accepted = true
}

// Single 120 Hz tick. The two endpoints share a level and movement code,
// never live player objects. No timers, wall clock, DOM or network calls.
export function stepSession(session, cmd, link) {
  session.accepted = false
  session.confirmedEntries.length = 0
  if (!session.time && !cmd.forward && !cmd.right && !cmd.jump) return
  const delay = Math.round(link.rtt * HZ / 2000)
  session.time++
  predict(session, cmd, delay)
  processCommands(session)
  if (session.time % INTERVAL === 0) sendSnapshot(session, delay, link)

  // A faster, later snapshot can overtake an earlier one. Take the newest
  // ready packet once per tick and discard the others without a second replay.
  const queue = session.snapshots
  let newest
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].due > session.time) continue
    const { packet } = queue.splice(i, 1)[0]
    if (newest) session.stale++
    else newest = packet
  }
  if (newest) reconcile(session, newest)
}
