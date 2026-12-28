import { arenas, COUNTDOWN, PROTOCOL, isInvite } from '../src/versus.js'

export const MAX_FRAME = 2048
const count = n => Number.isSafeInteger(n) && n >= 0 && n < 1e8
const axis = n => Number.isFinite(n) && Math.abs(n) <= 1

function control(values) {
  if (!Array.isArray(values) || values.length !== 6) return false
  const [forward,right,jump,yaw,pitch,fire] = values
  return axis(forward) && axis(right) && typeof jump === 'boolean' &&
    Number.isFinite(yaw) && Math.abs(yaw) <= 2*Math.PI &&
    Number.isFinite(pitch) && Math.abs(pitch) <= 1.48 && typeof fire === 'boolean'
}

export function parse(text, joined) {
  if (typeof text !== 'string' || text.length > MAX_FRAME) return null
  let msg
  try { msg = JSON.parse(text) } catch { return null }
  if (!msg || typeof msg !== 'object') return null
  const size = Object.keys(msg).length
  if (!joined) {
    if (msg.version !== PROTOCOL) return null
    if (msg.type === 'create' && size === 3 && arenas.has(msg.mode)) return msg
    if (msg.type === 'join' && size === 4 && isInvite(msg.room) &&
        (msg.resume === null || isInvite(msg.resume))) return msg
    return null
  }
  if (size === 1 && ['ping','leave','release'].includes(msg.type)) return msg
  if (msg.type === 'ready' && size === 2 && typeof msg.value === 'boolean') return msg
  if (msg.type !== 'input' || size !== 6 || !count(msg.round) || !count(msg.life) ||
      !count(msg.first) || !Number.isInteger(msg.viewed) || msg.viewed < -COUNTDOWN ||
      msg.viewed > 1e6 || !Array.isArray(msg.commands) || msg.commands.length < 1 ||
      msg.commands.length > 12 || !msg.commands.every(control)) return null
  return msg
}

// The socket owns a seat. Clients send only controls. A busy client cannot
// buy extra simulation ticks. Drop the oldest backlog above 200 ms.
export function enqueue(seat, game, msg) {
  if (msg.first !== seat.received+1 || msg.viewed > game.tick) return false
  for (const [forward,right,jump,yaw,pitch,fire] of msg.commands) {
    seat.queue.push({ seq:++seat.received, life:msg.life,
      forward, right, jump, yaw, pitch, fire, viewed:msg.viewed })
  }
  while (seat.queue.length > 24) seat.ack = seat.queue.shift().seq
  return true
}

export function release(seat) {
  seat.ack = seat.received
  seat.queue.length = 0
}

export function next(seat, player) {
  const cmd = seat.queue.shift()
  if (!cmd) return
  seat.ack = cmd.seq
  if (!player.out && cmd.life === player.generation) return cmd
}
