import { HZ, move } from './movement.js'
import { gap, playback } from './playback.js'
import { FRAME, arenas, COUNTDOWN, limit } from './versus.js'

export function predictor(mode, id) {
  return { world:arenas.get(mode), id, latest:null, history:[], pending:[], predicted:null,
    seq:0, sent:0, cursor:null, delay:null, lastRender:0, correction:0, wait:null, holds:0 }
}

export function releaseLocal(client) {
  client.pending.length = 0
  client.seq = client.sent
  if (client.latest) client.predicted = { ...client.latest.players[client.id] }
}

const axes = ['x','y','z','vx','vy','vz','yaw','pitch','stride']
function valid(p, i) {
  return p?.id === i && axes.every(k => Number.isFinite(p[k])) && typeof p.grounded === 'boolean' &&
    ['score','generation','hp','out','shield','finish','deaths'].every(k => Number.isSafeInteger(p[k]) && p[k] >= 0)
}

function predict(player, cmd, world) {
  move(player,cmd,world)
  player.stride += Math.hypot(player.vx,player.vz)/HZ
}

// Match scores, damage, shot traces and respawns only come from the server.
// Rebuild the local camera by replaying the controls it has yet to consume.
export function reconcile(client, frame, now) {
  const { latest, pending, id, world } = client
  const ack = frame.acks?.[id]
  if (!Number.isInteger(ack) || ack < 0 || !Number.isInteger(frame.tick) ||
      frame.tick < -COUNTDOWN || frame.tick > limit(world.id) ||
      !Array.isArray(frame.players) || frame.players.length !== 4 || !frame.players.every(valid) ||
      !Array.isArray(frame.effects) || frame.effects.length > 4) throw Error('Bad snapshot')
  const local = frame.players[id], fresh = latest?.round !== frame.round
  if (fresh) {
    client.history.length = 0
    client.cursor = null
    client.seq = client.sent = 0
    pending.length = 0
  } else if (frame.tick < latest.tick || ack < latest.acks[id]) throw Error('Old snapshot')
  if (ack > client.sent) throw Error('Unexpected input receipt')
  const warp = fresh || latest.players[id].generation !== local.generation ||
    !!latest.players[id].out !== !!local.out || latest.stage !== frame.stage || local.finish
  if (warp) releaseLocal(client)
  while (pending.length && pending[0].seq <= ack) {
    const item = pending.shift()
    if (item.seq === ack) client.wait = now-item.now
  }
  const rebuilt = { ...local }
  for (const item of pending) predict(rebuilt,item.cmd,world)
  client.correction = warp ? 0 : gap(client.predicted,rebuilt)
  client.predicted = rebuilt
  if (client.history.at(-1)?.tick === frame.tick) client.history.pop()
  client.history.push(frame)
  if (client.history.length > 32) client.history.shift()
  client.latest = frame
  client.arrival = now
}

export function sampleLocal(client, cmd, now) {
  if (client.pending.length >= 240) return
  const seq = ++client.seq
  client.pending.push({ seq, cmd, now })
  predict(client.predicted,cmd,client.world)
}

export function pack(client) {
  const { latest, id, pending, sent, seq } = client
  if (seq-sent < FRAME) return
  const items = pending.slice(-(seq-sent)).slice(0,12)
  const commands = items.map(({ cmd:c }) =>
    [c.forward,c.right,c.jump,c.yaw%(Math.PI*2),c.pitch,!!c.fire])
  client.sent += commands.length
  return { type:'input', round:latest.round, life:latest.players[id].generation,
    first:sent+1, viewed:Math.floor(client.cursor ?? latest.tick), commands }
}

export const opponents = (client, now) => playback(client,now,80).players
