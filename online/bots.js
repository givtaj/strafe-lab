import { gateRoute } from '../src/course.js'
import { HZ } from '../src/movement.js'
import { visible } from './combat.js'

export function brain(id) {
  return { waypoint:1, target:null, aimAt:0, nextShot:0, corner:id === 2 ? 0 : 2 }
}

function race(game, p, bot) {
  const fast = p.id === 2, vertical = game.world.id === 'updraft'
  const speed = fast ? .77 : vertical ? .42 : .61
  if (game.tick < (fast ? .32 : .85)*HZ) return {}
  if (vertical) {
    if (!fast && p.score === 2 && game.tick < 8*HZ) return {}
    // Let the launch solve its own flight. After the second landing,
    // accelerate west and take off before the gap in the balcony.
    if (!p.grounded && p.score < 2) return {}
    if (p.score === 0) return { forward:speed, yaw:0 }
    if (p.score === 1) return { forward:speed, yaw:Math.PI/2 }
    return { forward:1, yaw:-Math.PI/2, jump:p.grounded && p.x < (fast ? .45 : .1) && p.x > -1 }
  }
  const [x,z] = gateRoute[bot.waypoint]
  const dx = x-p.x, dz = z-p.z
  if (Math.hypot(dx,dz) < .7 && bot.waypoint < gateRoute.length-1) bot.waypoint++
  return { forward:speed, yaw:Math.atan2(dx,-dz) }
}

// Each fighter circles the four outer lanes, tracking a visible opponent
// independently of its feet. Delay and a small angular error make a fast
// strafe effective. No teleportation, aim through walls or special damage.
const corners = [[-9,-9],[9,-9],[9,9],[-9,9]]
function combat(game, p, bot) {
  const { tick, players, world } = game
  const fast = p.id === 2
  if (tick % 12 === p.id || !players[bot.target] || players[bot.target].out) {
    let best = Infinity, target = null
    for (const other of players) {
      if (!other || other === p || other.out || other.shield > tick) continue
      const range = Math.hypot(p.x-other.x,p.z-other.z)
      const cost = range - (other.id === bot.target ? 3 : 0)
      if (cost >= best || !visible(world,p,other)) continue
      best = cost
      target = other.id
    }
    if (target !== bot.target) bot.aimAt = tick + (fast ? 52 : 70)
    bot.target = target
  }

  const [x,z] = corners[bot.corner]
  const dx = x-p.x, dz = z-p.z
  if (Math.hypot(dx,dz) < 1.2) bot.corner = (bot.corner+1)%4
  const direction = Math.atan2(dx,-dz)
  const target = players[bot.target]
  if (!target) return { yaw:direction, forward:.8 }

  const range = Math.max(.1,Math.hypot(target.x-p.x,target.z-p.z))
  const wave = tick / HZ * (fast ? 3.8 : 3.1)
  const yaw = Math.atan2(target.x-p.x,p.z-target.z) + (.72*Math.sin(wave)+.25*Math.cos(2.4*wave))/range
  const pitch = Math.atan2(target.y-p.y-.46+.22*Math.sin(1.7*wave),range)
  const fire = tick >= Math.max(bot.aimAt,bot.nextShot)
  if (fire) bot.nextShot = tick + (fast ? 53 : 65)
  const speed = .58+.17*Math.sin(wave)
  return { yaw, pitch, fire, forward:Math.cos(direction-yaw)*speed,
    right:Math.sin(direction-yaw)*speed, jump:(tick+p.id*64)%335 === 0 }
}

export function steer(game, p) {
  const bot = game.bots[p.id]
  return game.frag ? combat(game,p,bot) : race(game,p,bot)
}
