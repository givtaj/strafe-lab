import { relay } from './course.js'
import { buildBsp } from './bsp.js'
import { HZ } from './movement.js'
import { tracks } from './race.js'

export const arenas = new Map([[relay.id, { ...relay, ...buildBsp(relay.solids) }], ...tracks])
export const names = ['P1', 'P2', 'Flux', 'Nova']
export const colors = [0xc1ff39, 0x4af0fe, 0xff9f37, 0xff61bb]
export const TARGET = 8, COUNTDOWN = 3 * HZ, COOLDOWN = 22
export const limit = mode => (mode === 'relay' ? 180 : 60) * HZ
export const FRAME = HZ / 20
export const PROTOCOL = 1

export const isInvite = value => typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)

export function standings(players, frag) {
  return players.filter(Boolean).sort((a,b) => frag ?
    b.score-a.score || a.deaths-b.deaths :
    b.score-a.score || a.finish-b.finish)
}
