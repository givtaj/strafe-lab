import { HZ } from '../src/movement.js'
import { newRun, tick } from '../src/simulation.js'
import { track, defaultLink, defaultInput, EVERY, MAX_BATCH, MAX_PENDING, lagTicks, validInput, validLink } from '../src/race.js'
import { newBot, stepBot, changeRoute, botState } from './bot.js'

export const GRACE = 8 * HZ

export function createArena(world = track) {
  return { world, time: 0, serial: 0, seats: [null, null], bot: newBot(world) }
}

function spawn(arena, seat, drill) {
  seat.run = newRun()
  seat.drill = drill
  const starts = drill ? arena.world.drillPads : arena.world.starts
  Object.assign(seat.run.player, starts[seat.id])
  seat.generation = ++arena.serial
  seat.finish = null
  seat.stride = 0
  seat.yaw = 0
  // Flush inputs from the previous life. Its delayed snapshots still arrive
  // in time order. A generation boundary must never produce a glide to spawn.
  seat.ack = seat.received
  seat.queue.length = 0
  seat.nextDue = 0
}

// The transport maps private reconnect credentials to a seat. The simulation
// only needs a validated slot number, never credentials or client timestamps.
export function join(arena, id, link = defaultLink()) {
  const prior = arena.seats[id]
  if (prior?.online) throw Error('Seat already occupied')
  const seat = {
    ...prior, id, online: true, expires: null, credit: 2 * MAX_BATCH,
    link: { ...link }, ack: 0, received: 0, skipped: 0, nextDue: 0, queue: [],
    outbound: [], lost: 0, generation: ++arena.serial,
  }
  arena.seats[id] = seat
  if (!prior) spawn(arena, seat, false)
  return seat
}

export function disconnect(arena, seat) {
  if (!seat.online) return
  seat.online = false
  seat.expires = arena.time + GRACE
  seat.queue.length = 0
  seat.outbound.length = 0
}

const actions = [null, 'reset', 'drill', 'route']

export function submit(arena, seat, message) {
  if (!seat.online || !message || Object.keys(message).length !== 5) return false
  const { first, skip, commands, link, action } = message
  if (first !== seat.received + 1 || !Array.isArray(commands) ||
      !Number.isInteger(skip) || skip < 0 || skip + commands.length > MAX_PENDING ||
      !commands.length || commands.length > MAX_BATCH || !commands.every(validInput) ||
      !validLink(link) || !actions.includes(action)) return false
  // Charge elapsed server ticks, with limited tolerance for a render batch.
  // Never run more than one physics step per server tick, even after a stall.
  if (commands.length > seat.credit) return false
  seat.credit -= commands.length
  seat.received += skip
  seat.skipped += skip

  // These explicit lab controls are out of band. Movement and the resulting
  // authoritative snapshots still travel over the two delayed paths.
  if (action === 'reset' || action === 'drill') spawn(arena, seat, action === 'drill' && !seat.drill)
  if (action === 'route') changeRoute(arena.bot)
  const canOvertake = skip > 0 || link.rtt < seat.link.rtt
  seat.link = { ...link }
  const earliest = arena.time + 1 + lagTicks(link.rtt)
  // Two ticks of initial headroom absorb small variations in HTTP arrival.
  // Two regular POSTs can arrive in the same tick. The credit cap bounds
  // their backlog. Keep every input (including one-tick jumps) in order.
  // Only a lag reduction or an explicit skip may supersede a delayed tail.
  let due = seat.nextDue
  if (due < earliest || (canOvertake && due > earliest + 6)) due = earliest + 2
  while (seat.queue.length && seat.queue.at(-1).due >= due) {
    seat.queue.pop()
    seat.skipped++
  }
  for (const cmd of commands) {
    seat.queue.push({ seq: ++seat.received, due: due++, cmd: { ...cmd } })
  }
  seat.nextDue = due
  return true
}

function runSeat(arena, seat) {
  // Keep the exercise's position, velocity and phase together on reconnect.
  // A real race keeps its clock running and coasts with neutral controls.
  if (seat.drill && !seat.online) return
  seat.credit = Math.min(2 * MAX_BATCH, seat.credit + 1)
  let cmd = defaultInput()
  if (seat.queue.length && seat.queue[0].due <= arena.time) {
    const next = seat.queue.shift()
    seat.ack = next.seq
    cmd = next.cmd
    seat.yaw = cmd.yaw
  }
  const { run } = seat
  if (seat.drill) {
    // Opt-in exercise for a second tab on a single keyboard. It is labelled
    // and excluded from the race. A hidden tab need not synthesize input.
    cmd = { right: Math.floor((run.clock + 28) / 52) % 2 ? -1 : 1, yaw: 0 }
    seat.yaw = Math.PI
  }
  tick(run, cmd, arena.world)
  const p = run.player
  seat.stride += Math.hypot(p.vx, p.vz) / HZ
  if (run.passed === arena.world.gates.length && seat.finish === null) seat.finish = arena.time
}

function runnerState(seat) {
  if (!seat?.online) return null
  const { run, ack, generation, yaw, stride, finish, skipped, drill } = seat
  return {
    ...run.player, generation, ack, yaw, stride, skipped, drill, rtt: seat.link.rtt,
    passed: run.passed, ticks: run.ticks, finish,
  }
}

export function snapshot(arena) {
  return {
    map: arena.world.id, tick: arena.time, runners: arena.seats.map(runnerState),
    bot: botState(arena.bot, arena.time),
  }
}

function transmit(arena) {
  const frame = snapshot(arena)
  const number = arena.time / EVERY
  for (const seat of arena.seats) {
    if (!seat?.online) continue
    const { rtt, jitter, loss } = seat.link
    if (loss && number % 5 === 0) {
      seat.lost++
      continue
    }
    const variation = jitter ? [0, 6, -5, 3, 0, -6, 5, -2][number % 8] : 0
    const due = arena.time + Math.max(0, lagTicks(rtt) + variation)
    seat.outbound.push({ due, packet: { ...frame, lost: seat.lost } })
  }
}

// A frame is a value captured at send time. A late older packet may arrive
// after a newer one. Each browser filters its own stale frames.
export function stepArena(arena, deliver) {
  arena.time++
  for (const seat of arena.seats) {
    if (!seat) continue
    if (!seat.online && arena.time >= seat.expires) arena.seats[seat.id] = null
    else runSeat(arena, seat)
  }
  stepBot(arena.bot)
  if (arena.time % EVERY === 0) transmit(arena)
  for (const seat of arena.seats) {
    if (!seat?.online) continue
    for (let i = 0; i < seat.outbound.length;) {
      const queued = seat.outbound[i]
      if (queued.due > arena.time) i++
      else {
        seat.outbound.splice(i, 1)
        deliver?.(seat.id, queued.packet)
      }
    }
  }
}
