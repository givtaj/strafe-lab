import { HZ, createPlayer, move } from '../src/movement.js'
import { track, tracks } from '../src/race.js'

// The two outer items are collected in turn. If the direct edge closes,
// the route visits the arch in Sunwell or the jump pad in Updraft.
export function newBot(world = track, blocked = world.id === 'updraft') {
  return {
    world, player: createPlayer(world.pickups[0]), yaw: Math.PI / 2, stride: 0,
    outer: 1, target: blocked ? 2 : 1, blocked, replans: 0, trips: 0,
    elapsed: 0, last: 0, via: blocked, lastVia: false,
  }
}

export function changeRoute(bot) {
  bot.blocked = !bot.blocked
  bot.target = bot.blocked && bot.player.y === 0 && bot.player.grounded ? 2 : bot.outer
  bot.replans++
  if (bot.blocked) bot.via = true
}

export function stepBot(bot) {
  const p = bot.player, goal = bot.world.pickups[bot.target]
  const dx = goal.x - p.x, dz = goal.z - p.z
  const gap = Math.hypot(dx, dz)
  const speed = Math.hypot(p.vx, p.vz)
  bot.elapsed++
  // Brake using ground friction near a pickup. Turn and accelerate with
  // the same movement and collision step a human uses, even mid-detour.
  if (gap > .1) bot.yaw = Math.atan2(dx, -dz)
  // Coast along the pad's trajectory, then steer off the span toward the item.
  const drive = p.grounded && (gap > .82 || (gap > .24 && speed < .5))
  const step = move(p, { forward: drive ? .75 : 0, yaw: bot.yaw }, bot.world)
  bot.stride += Math.hypot(p.vx, p.vz) / HZ
  if (step.launch) bot.target = bot.outer
  if (!p.grounded || p.y !== goal.y || gap > .24 || speed > 0) return
  if (bot.target === 2) {
    bot.target = bot.outer
  } else {
    bot.trips++
    bot.last = bot.elapsed
    bot.lastVia = bot.via
    bot.elapsed = 0
    bot.via = bot.blocked
    bot.outer = 1 - bot.outer
    bot.target = bot.blocked ? 2 : bot.outer
  }
}

export function pose(bot) {
  return { ...bot.player, yaw: bot.yaw, stride: bot.stride }
}

// Record an open out-and-back once. This comparison never replans, competes
// for an item or sends input. Its motion is a recording, even after B.
function record(world) {
  const racer = newBot(world, false), frames = []
  while (racer.trips < 2) {
    if (frames.length >= 8 * HZ) throw Error('Open route did not finish')
    frames.push(pose(racer))
    stepBot(racer)
  }
  return { frames, leg: racer.last }
}
const recordings = new Map([...tracks.values()].map(world => [world, record(world)]))

export function botState(bot, tick) {
  const recording = recordings.get(bot.world)
  const frame = tick % recording.frames.length
  return {
    ...pose(bot), blocked: bot.blocked, target: bot.target, outer: bot.outer, replans: bot.replans,
    last: bot.last, via: bot.lastVia, elapsed: bot.elapsed, trips: bot.trips,
    ghost: { ...recording.frames[frame], lap: Math.floor(tick / recording.frames.length) },
    baseline: recording.leg,
  }
}
