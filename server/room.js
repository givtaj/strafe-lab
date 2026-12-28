import { advance } from '../src/simulation.js'
import { validLink } from '../src/race.js'
import { createArena, join, disconnect, snapshot, stepArena, submit } from './arena.js'

// Node and the browser worker use the same arena, clock and seat rules.
// Only the welcome and input paths see credentials, never the snapshots.
export function room(world, randomUUID) {
  let arena = createArena(world), timer
  const peers = [null, null], tickets = [null, null]

  function deliver(id, frame) {
    peers[id]?.send(frame)
  }

  function run() {
    if (timer) return
    let last = performance.now(), remainder = 0
    timer = setInterval(() => {
      const now = performance.now()
      remainder = advance(remainder, (now - last) / 1000, () => stepArena(arena, deliver))
      last = now
      if (arena.seats.some(Boolean)) return
      clearInterval(timer)
      timer = null
      arena = createArena(world)
    }, 4)
    timer.unref?.()
  }

  function connect(body, peer) {
    if (!body || Object.keys(body).length !== 2 || !validLink(body.link) ||
        !(body.resume === null || typeof body.resume === 'string')) return { status: 400 }
    let id = arena.seats.findIndex((seat, i) => seat && tickets[i] === body.resume)
    const resumed = id !== -1
    if (!resumed) id = arena.seats.indexOf(null)
    if (id === -1) return { status: 409 }

    if (peers[id]) {
      disconnect(arena, arena.seats[id])
      peers[id].close()
    }
    const seat = join(arena, id, body.link)
    tickets[id] = randomUUID()
    const active = { ...peer, key: randomUUID() }
    peers[id] = active
    const welcome = { id, key: active.key, resume: tickets[id], resumed, initial: snapshot(arena) }
    run()
    return {
      status: 200, welcome,
      leave() {
        if (peers[id] !== active) return
        peers[id] = null
        disconnect(arena, seat)
      },
    }
  }

  function input(body) {
    const id = peers.findIndex(peer => peer && peer.key === body?.key)
    if (id === -1) return 401
    if (Object.keys(body).length !== 2 || !submit(arena, arena.seats[id], body.batch)) return 400
    return 204
  }

  return { connect, input, stop: () => clearInterval(timer) }
}
