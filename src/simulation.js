import { createPlayer, move, DT } from './movement.js'
import { spawn, gates, opening, solids } from './course.js'

export function newRun() {
  return { player: createPlayer(spawn), ticks: 0, passed: 0 }
}

export function tick(run, cmd) {
  const p = run.player
  if (!run.ticks && !cmd.forward && !cmd.right && !cmd.jump) return
  const gate = gates[run.passed]
  move(p, cmd, solids)
  if (!gate) return // Free exploration after the finish, with the time frozen.
  run.ticks++
  if (Math.abs(p.x - gate.x) < opening && Math.abs(p.z - gate.z) <= 0.43) {
    run.passed++
  }
}

// A long frame cannot queue more than 100 ms of work. Return the sub-tick remainder.
export function advance(remainder, elapsed, step) {
  let time = remainder + Math.min(elapsed, 0.1)
  while (time + 1e-12 >= DT) {
    step()
    time -= DT
  }
  return Math.max(0, time)
}
