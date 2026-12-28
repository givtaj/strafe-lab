import { createPlayer, move, DT, HZ } from './movement.js'
import { spawn, gates, solids } from './course.js'
import { buildBsp } from './bsp.js'
import { emit, sampleGates } from './gates.js'

export const courseTree = buildBsp(solids)

export const ROUND = 12 * HZ, FREEZE = 4 * HZ, RESPAWN = 2 * HZ

export function newRun(mode = 'lap') {
  return {
    player: createPlayer(spawn), ticks: 0, clock: 0, passed: 0, score: 0,
    inside: null, dwell: 0, ignored: null, outbox: [], mode, phase: 'live',
    deadline: 1 + ROUND, enabledAt: null, eliminatedAt: null, warped: false,
  }
}

function respawn(run) {
  Object.assign(run.player, createPlayer(spawn))
  run.inside = null
  run.dwell = 0
  run.ignored = null
  run.warped = true
}

// The comparison modes share the same movement and triggers. Only the rule
// deciding when a command can reach movement changes after elimination.
function allowMovement(run, cmd) {
  const team = run.mode === 'round'
  if (team && run.clock === run.deadline) {
    run.phase = 'freeze'
    run.enabledAt = run.clock + FREEZE
    run.passed = run.score = run.ticks = 0
    respawn(run)
    emit(run, 'round.freeze', { enabledAt: run.enabledAt, passed: 0, score: 0 })
  }
  if (run.clock === run.enabledAt) {
    if (team) run.deadline = run.clock + ROUND
    else respawn(run)
    const wait = run.eliminatedAt == null ? null : run.clock - run.eliminatedAt
    run.phase = 'live'
    run.enabledAt = run.eliminatedAt = null
    emit(run, 'move.enabled', { wait })
    return true
  }
  if (run.phase !== 'live') return false
  if (!cmd.eliminate) return true
  run.eliminatedAt = run.clock
  run.enabledAt = team ? run.deadline + FREEZE : run.clock + RESPAWN
  run.phase = 'out'
  run.player.vx = run.player.vy = run.player.vz = 0
  emit(run, 'player.out', { enabledAt: run.enabledAt })
  return false
}

export function tick(run, cmd, world = courseTree) {
  run.outbox.length = 0
  run.warped = false
  if (!run.clock && !cmd.forward && !cmd.right && !cmd.jump &&
      !(cmd.eliminate && run.mode !== 'lap')) return
  run.clock++
  const courseGates = world.gates ?? gates
  const finished = run.passed === courseGates.length
  if (!finished && run.mode !== 'lap' && !allowMovement(run, cmd)) return
  const query = move(run.player, cmd, world)
  if (!finished) run.ticks++
  sampleGates(run, courseGates)
  return query
}

// A long frame cannot queue more than 100 ms of work. Return the sub-tick remainder.
export function advance(remainder, elapsed, step) {
  let time = remainder + Math.min(elapsed, 0.1)
  while (time + 1e-12 >= DT) {
    // A teaching breakpoint stops after this tick, even on a catch-up frame.
    if (step() === false) return 0
    time -= DT
  }
  return Math.max(0, time)
}
