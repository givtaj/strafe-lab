import { EYE, HZ } from '../src/movement.js'
import { COOLDOWN } from '../src/versus.js'

// Intersect the ray interval on each axis. A ray parallel to a face only
// enters if its origin already lies between the two faces on that axis.
export function distance(origin, dir, min, max) {
  let near = 0, far = Infinity
  for (let i=0; i<3; i++) {
    if (Math.abs(dir[i]) < 1e-9) {
      if (origin[i] < min[i] || origin[i] > max[i]) return Infinity
      continue
    }
    const a = (min[i]-origin[i]) / dir[i], b = (max[i]-origin[i]) / dir[i]
    near = Math.max(near, Math.min(a,b))
    far = Math.min(far, Math.max(a,b))
    if (far < near) return Infinity
  }
  return near
}

function wall(world, origin, dir) {
  let depth = Infinity
  for (const { min, max } of world.solids) depth = Math.min(depth, distance(origin,dir,min,max))
  return depth
}

const eyes = p => [p.x,p.y+EYE,p.z]
export function visible(world, observer, target) {
  const offset = [target.x-observer.x, target.y-observer.y-.33, target.z-observer.z]
  return wall(world,eyes(observer),offset) > 1
}

export const REWIND = HZ / 5

// The client can identify the tick it saw, never the victim or damage.
// Only rewind remote bodies, up to 200 ms, and never reach into a past life.
export function trace(game, p, viewed) {
  const { tick, world, players, history } = game
  const old = history[Math.max(0, Math.min(history.length-1, viewed-tick+history.length))]
  const origin = eyes(p), cos = Math.cos(p.pitch)
  const dir = [Math.sin(p.yaw)*cos,Math.sin(p.pitch),-Math.cos(p.yaw)*cos]
  let depth = Math.min(64,wall(world,origin,dir)), target = null
  for (const other of players) {
    if (!other || other === p || other.out) continue
    const historic = viewed < tick && old?.[other.id]
    const body = historic && historic.generation === other.generation ? historic : other
    const { x, y, z } = body
    const d = distance(origin,dir,[x-.35,y,z-.35],[x+.35,y+1.8,z+.35])
    if (d >= depth) continue
    depth = d
    target = other.shield > tick ? null : other.id
  }
  return { tick, by:p.id, target, from:origin, end:origin.map((v,i) => v+dir[i]*depth), frag:false }
}

export function recordBodies(game) {
  game.history.push(game.players.map(p => p && !p.out ?
    { x:p.x, y:p.y, z:p.z, generation:p.generation } : null))
  if (game.history.length > REWIND) game.history.shift()
}

// Resolve every shot from the same world before applying damage, so two
// players who fire on the same tick can trade frags regardless of slot order.
export function shoot(game, commands) {
  const shots = []
  for (const p of game.players) {
    if (!p || p.out || game.tick < p.fireAt || !commands[p.id]?.fire) continue
    p.shield = 0
    p.fireAt = game.tick + COOLDOWN
    shots.push(p)
  }
  const effects = shots.map(p => trace(game,p,commands[p.id].viewed ?? game.tick))
  for (const shot of effects) {
    game.effects.push(shot)
    if (shot.target === null) continue
    const victim = game.players[shot.target]
    if (victim.out) continue
    victim.hp -= 25
    if (victim.hp > 0) continue
    shot.frag = true
    victim.out = game.tick + 2*HZ
    victim.deaths++
    game.players[shot.by].score++
  }
}

export function safeStart(game) {
  let best = -Infinity, start
  for (const spot of game.world.starts) {
    let nearest = Infinity
    for (const p of game.players) {
      if (!p || p.out) continue
      const d = Math.hypot(p.x-spot.x,p.z-spot.z)
      nearest = Math.min(nearest,d + (visible(game.world,spot,p) ? 0 : 4))
    }
    if (nearest > best) {
      best = nearest
      start = spot
    }
  }
  return start
}
