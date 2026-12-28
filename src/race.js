import { buildBsp } from './bsp.js'
import { gateSolids, gates, pickups, starts, drillPads, updraft } from './course.js'
import { HZ } from './movement.js'

const sunwell = { id: 'sunwell', name: 'Sunwell', solids: gateSolids,
  starts, drillPads, gates, pickups, pads: [] }

// Each tab, the server and the bot use the same immutable course definition.
export const tracks = new Map([sunwell, updraft].map(level =>
  [level.id, { ...level, ...buildBsp(level.solids) }]))
export const track = tracks.get('sunwell')
export const EVERY = HZ / 20
export const BATCH = 4
export const MAX_BATCH = 12
export const MAX_PENDING = 2 * HZ
export const MAX_LAG = 600
export const lagTicks = rtt => Math.round(rtt * HZ / 2000)
export const defaultLink = () => ({ rtt: 200, jitter: false, loss: false })
export const defaultInput = () => ({ forward: 0, right: 0, jump: false, yaw: 0 })

// One slow frame can add 12 ticks to as many as three unsent commands.
// Carry that short tail into the next POST so a jump is never discarded
// just because the renderer needed one catch-up frame. A longer stall
// still retires old controls, reported by the next acknowledgement.
export function takeBatch(out, seq, action, link) {
  const first = seq - out.length + 1
  const skip = out.length >= MAX_BATCH + BATCH ? out.length - BATCH : 0
  out.splice(0, skip)
  return { first, skip, commands: out.splice(0,MAX_BATCH), action, link }
}

// The wire format carries controls only. Both sides feed this same set
// of finite, bounded values into the existing fixed-step movement solver.
export function validInput(cmd) {
  return !!cmd && Object.keys(cmd).length === 4 &&
    Number.isFinite(cmd.forward) && Math.abs(cmd.forward) <= 1 &&
    Number.isFinite(cmd.right) && Math.abs(cmd.right) <= 1 &&
    Number.isFinite(cmd.yaw) && Math.abs(cmd.yaw) <= 2 * Math.PI &&
    typeof cmd.jump === 'boolean'
}

export function validLink(link) {
  return !!link && Object.keys(link).length === 3 &&
    Number.isInteger(link.rtt) && link.rtt >= 0 && link.rtt <= MAX_LAG &&
    link.rtt % 50 === 0 && typeof link.jitter === 'boolean' && typeof link.loss === 'boolean'
}
