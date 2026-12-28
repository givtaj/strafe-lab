import { advance } from '../src/simulation.js'
import { FRAME, PROTOCOL } from '../src/versus.js'
import { gameFor, snapshot, step } from './game.js'
import { enqueue, next, parse, release } from './protocol.js'

export const MAX_ROOMS = 6, MAX_SOCKETS = MAX_ROOMS*2 + 8
export const GRACE = 30_000, IDLE = 600_000, LIFETIME = 1_800_000
const status = seat => !seat ? 'open' : !seat.peer ? 'away' : seat.ready ? 'ready' : 'here'

function frame(room) {
  const { game, seats, round } = room
  const stage = !game ? 'lobby' : game.done ? 'result' :
    seats.every(s => s?.peer) ? 'playing' : 'paused'
  return JSON.stringify({ type:'frame', round, stage, seats:seats.map(status),
    acks:seats.map(s => s?.ack ?? 0), ...(game && snapshot(game)) })
}

function send(peer, data) {
  try { peer.socket.send(data) }
  catch { peer.failed = true }
}

function broadcast(room, now) {
  const data = frame(room)
  for (const seat of room.seats) {
    // Don't queue a stream of snapshots behind a stalled connection.
    if (seat?.peer && (!room.game || room.game.done || now-seat.peer.last < 5500)) send(seat.peer,data)
  }
}

function resetInput(seat) {
  seat.received = seat.ack = 0
  seat.queue = []
}

// The clock and socket adapter live outside the match. Keep room keys
// and private, rotating seat tickets out of all shared snapshots.
export class Hub {
  constructor(randomId) {
    this.randomId = randomId
    this.rooms = new Map()
    this.peers = new Set()
  }

  open(socket, now) {
    if (this.peers.size >= MAX_SOCKETS) return null
    const peer = { socket, last:now, tokens:60, room:null, seat:null }
    this.peers.add(peer)
    return peer
  }

  close(peer, now, reason = '', leave = false) {
    if (!this.peers.delete(peer)) return
    const { seat, room, socket } = peer
    if (seat && seat.peer === peer) {
      seat.peer = null
      seat.ready = false
      seat.until = now + GRACE
      for (const s of room.seats) if (s) release(s)
      if (leave) this.vacate(room,seat)
      broadcast(room,now)
    }
    try {
      if (reason) socket.send(JSON.stringify({ type:'error', reason }))
      socket.close(reason ? 4000 : 1000,reason)
    } catch { /* Transport already closed. */ }
  }

  vacate(room,seat) {
    room.seats[seat.id] = null
    room.game = null
    for (const other of room.seats) if (other) other.ready = false
    if (room.seats.every(s => !s)) this.rooms.delete(room.key)
  }

  expire(room, now, reason) {
    this.rooms.delete(room.key)
    for (const s of room.seats) {
      if (!s?.peer) continue
      s.peer.seat = null
      this.close(s.peer,now,reason)
    }
  }

  join(peer, msg, now) {
    let room
    if (msg.type === 'create') {
      if (this.rooms.size >= MAX_ROOMS) return this.close(peer,now,'busy')
      const key = this.randomId()
      room = { key, mode:msg.mode, round:0, seats:[null,null], game:null, created:now, active:now }
      this.rooms.set(key,room)
    } else {
      room = this.rooms.get(msg.room)
      if (!room) return this.close(peer,now,'expired')
    }
    let seat = room.seats.find(s => s && s.ticket === msg.resume)
    if (!seat) {
      const id = room.seats.indexOf(null)
      if (id < 0) return this.close(peer,now,'full')
      seat = room.seats[id] = { id, ready:false }
    } else if (seat.peer) {
      this.close(seat.peer,now,'replaced')
    }
    peer.room = room
    peer.seat = seat
    seat.ticket = this.randomId()
    seat.peer = peer
    resetInput(seat)
    room.active = room.last = now
    send(peer,JSON.stringify({ type:'welcome', version:PROTOCOL, mode:room.mode, id:seat.id,
      room:room.key, ticket:seat.ticket }))
    broadcast(room,now)
  }

  receive(peer, text, now) {
    if (!this.peers.has(peer)) return
    peer.tokens = Math.min(60,peer.tokens + Math.max(0,now-peer.last)*.032) - 1
    peer.last = now
    if (peer.tokens < 0) return this.close(peer,now,'rate')
    const { room, seat } = peer
    const msg = parse(text,!!seat)
    if (!msg) return this.close(peer,now,'protocol')
    if (!seat) return this.join(peer,msg,now)
    if (msg.type === 'leave') return this.close(peer,now,'',true)
    if (msg.type === 'ping') return send(peer,'{"type":"pong"}')
    if (msg.type === 'release') return release(seat)
    const { game, seats } = room
    if (msg.type === 'ready') {
      if (game && !game.done || seat.ready === msg.value) return
      seat.ready = msg.value
      room.active = now
      if (seats.every(s => s?.peer && s.ready)) {
        room.round++
        room.last = now
        room.remainder = 0
        room.game = gameFor(room.mode)
        for (const s of seats) {
          resetInput(s)
          s.ready = false
        }
      }
      return broadcast(room,now)
    }
    if (!game || game.done || msg.round !== room.round || game.tick < 0) return
    if (!enqueue(seat,game,msg)) return this.close(peer,now,'protocol')
    if (!seats.every(s => s?.peer)) release(seat)
  }

  update(now) {
    for (const peer of this.peers) {
      if (peer.failed || now-peer.last >= (peer.seat ? 20_000 : 6000)) this.close(peer,now)
    }
    let playing = false
    for (const room of this.rooms.values()) {
      if (now-room.created >= LIFETIME || now-room.active >= IDLE) {
        this.expire(room,now,'expired')
        continue
      }
      for (const s of room.seats) {
        if (s && !s.peer && now >= s.until) {
          this.vacate(room,s)
          broadcast(room,now)
        }
      }
      const { game, seats } = room
      if (!game || game.done || !seats.every(s => s?.peer)) continue
      playing = true
      const elapsed = Math.max(0,now-room.last)/1000
      room.last = room.active = now
      room.remainder = advance(room.remainder,elapsed,() => {
        const commands = game.tick < 0 ? [] : seats.map((s,i) => next(s,game.players[i]))
        step(game,commands)
        if (game.done || game.tick % FRAME === 0) broadcast(room,now)
        if (game.done) return false
      })
    }
    return playing
  }
}
