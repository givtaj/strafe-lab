import { BATCH, MAX_PENDING, defaultInput, takeBatch } from './race.js'
import { transport } from './transport.js'
import { createClient, accept, predict } from './playback.js'

const REQUEST_MS = 5000
const ticket = value => typeof value === 'string' && value.length === 36

function takeTicket(storageKey) {
  // Store a map's ticket only on departure. A newly duplicated tab must
  // never inherit the ticket of the runner currently playing that map.
  try {
    const saved = sessionStorage.getItem(storageKey)
    sessionStorage.removeItem(storageKey)
    return ticket(saved) ? saved : null
  } catch { /* Storage is optional for an in-page reconnect. */ }
  return null
}

// Only one input batch can be in flight. A failed send may have reached
// the arena, so rejoin rather than guessing which action ran.
export function connection(link, events, world) {
  const storageKey = 'strafe.room.' + world.id
  let resume = takeTicket(storageKey), active, retry, welcome
  function stop() {
    clearTimeout(retry)
    active?.controller.abort()
    active = null
  }

  async function connect() {
    stop()
    const channel = active = {
      controller: new AbortController(), client: null, out: [], actions: [], sending: false,
    }
    const { signal } = channel.controller
    let full = false
    const timeout = setTimeout(() => channel.controller.abort(), REQUEST_MS)
    try {
      channel.wire = transport(world.id, signal)
      events.status('Connecting', channel.wire.mode)
      const code = await channel.wire.join({ resume, link }, packet => {
        if (channel !== active || signal.aborted) return
        const now = performance.now()
        if (!channel.client) {
          clearTimeout(timeout)
          if (packet?.initial?.map !== world.id || !ticket(packet.key) ||
              !ticket(packet.resume) || typeof packet.resumed !== 'boolean') throw Error('Invalid welcome')
          channel.client = createClient(packet.id, packet.initial, now)
          resume = packet.resume
          channel.key = packet.key
          events.join(channel.client, packet.resumed)
          welcome = true
          events.status('Live', channel.wire.mode)
        } else {
          accept(channel.client, packet, now)
        }
      })
      full = code === 409
    } catch (error) {
      if (!signal.aborted && !(error instanceof TypeError)) console.warn('Race stream interrupted. Retrying.')
    } finally {
      clearTimeout(timeout)
      if (active === channel) {
        stop()
        events.status(full ? 'Room full' : welcome ? 'Reconnecting' : 'Server offline', channel.wire?.mode)
        retry = setTimeout(connect, full ? 2200 : 1000)
      }
    }
  }

  async function flush(channel = active, tail = false) {
    if (!channel?.client || channel.sending || channel.controller.signal.aborted) return
    const { out, actions, client, key, controller } = channel
    if (!out.length || (out.length < BATCH && !actions.length && !tail)) return
    channel.sending = true
    const batch = takeBatch(out, client.seq, actions.shift() ?? null, link)
    // The return stream can still be healthy when sending input stalls.
    const timeout = setTimeout(() => controller.abort(), REQUEST_MS)
    try {
      await channel.wire.input({ key, batch })
      channel.sending = false
      if (active === channel) flush(channel, document.hidden)
    } catch {
      controller.abort()
    } finally {
      clearTimeout(timeout)
    }
  }

  window.addEventListener('pagehide', () => {
    if (resume) {
      try { sessionStorage.setItem(storageKey, resume) } catch { /* Private browsing. */ }
    }
    stop()
  })
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return
    // Another visit in this tab may already have rotated the ticket.
    resume = takeTicket(storageKey) ?? resume
    connect()
  })
  setInterval(() => {
    if (active?.client && !document.hidden && performance.now() - active.client.arrival > 3500) {
      active.controller.abort()
    }
  }, 1000)
  connect()
  return {
    connect,
    sample(cmd, now) {
      if (!active?.client) return
      if (active.client.pending.length >= MAX_PENDING) return active.controller.abort()
      active.out.push(predict(active.client, cmd, now))
    },
    send() { flush() },
    release() { flush(active, true) },
    control(action) {
      if (!active?.client || active.actions.length >= 4) return
      if (action === 'reset' || action === 'drill') {
        // The server respawns before applying this batch. Preserve its sequence
        // numbers but cancel old movement in both the outbox and replay queue.
        for (const cmd of active.out) Object.assign(cmd, defaultInput())
      }
      active.actions.push(action)
      flush()
    },
    get client() { return active?.client },
  }
}
