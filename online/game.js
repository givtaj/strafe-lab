import { createPlayer, HZ, move } from '../src/movement.js'
import { sampleGates } from '../src/gates.js'
import { arenas, COUNTDOWN, FRAME, limit, TARGET } from '../src/versus.js'
import { recordBodies, safeStart, shoot } from './combat.js'
import { brain, steer } from './bots.js'

function spawn(start, id) {
  return { ...createPlayer(start), id, yaw:start.yaw ?? 0, pitch:0, stride:0, score:0,
    generation:0, hp:100, deaths:0, out:0, shield:0, fireAt:0, finish:0 }
}

export function gameFor(mode, solo = false) {
  const world = arenas.get(mode)
  const frag = world.id === 'relay'
  const players = [0,1,2,3].map(id => {
    if (solo && id === 1) return null
    if (frag || id < 2) return spawn(world.starts[id],id)
    const start = world.starts[id-2]
    return spawn({ ...start, x:start.x*2.7 },id)
  })
  const gates = players.map(player => ({ player, clock:0, outbox:[], passed:0, score:0 }))
  return { tick:-COUNTDOWN, world, players, frag, done:false, gates, effects:[],
    history:[], bots:[null,null,brain(2),brain(3)] }
}

function respawn(game, p) {
  const start = safeStart(game)
  Object.assign(p,createPlayer(start),{ yaw:start.yaw, pitch:0, stride:0,
    hp:100, out:0, generation:p.generation+1, shield:game.tick+HZ })
  if (p.id >= 2) {
    const bot = game.bots[p.id] = brain(p.id)
    bot.corner = start.x < 0 ? (start.z <= 0 ? 0 : 3) : (start.z < 0 ? 1 : 2)
  }
}

// This is the entire simulation step, shared with offline bot practice.
// Room clocks and socket bookkeeping never enter the movement equations.
export function step(game, inputs) {
  if (game.done || ++game.tick <= 0) return
  const { tick, world, players, frag } = game
  const commands = inputs.slice(0,2)
  for (const p of players) {
    if (!p || p.finish) continue
    if (p.out) {
      commands[p.id] = undefined
      if (tick >= p.out) respawn(game,p)
      continue
    }
    if (p.id >= 2) commands[p.id] = steer(game,p)
  }
  for (const p of players) {
    if (!p || p.out || p.finish) continue
    const cmd = commands[p.id] ?? {}
    p.yaw = cmd.yaw ?? p.yaw
    p.pitch = cmd.pitch ?? p.pitch
    move(p,cmd,world)
    p.stride += Math.hypot(p.vx,p.vz) / HZ
    if (frag) continue
    const run = game.gates[p.id]
    run.clock = tick
    sampleGates(run,world.gates)
    p.score = run.passed
    if (p.score === world.gates.length) p.finish = tick
  }
  if (frag) {
    while (game.effects.length && game.effects[0].tick <= tick-FRAME) game.effects.shift()
    shoot(game,commands)
    recordBodies(game)
  }
  game.done = tick >= limit(world.id) || (frag ?
    players.some(p => p?.score >= TARGET) : players.every(p => !p || p.finish))
}

export function snapshot(game) {
  return { tick:game.tick, done:game.done, players:game.players.map(p => p && { ...p }),
    effects:game.effects.slice() }
}
