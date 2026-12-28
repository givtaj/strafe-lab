// Each tab owns one port. A seat can only submit its own inputs. Dropping
// a slow tab's snapshots must never stall its partner or grow an unbounded queue.
export function attach(port, rooms) {
  let race, session, closed = false, inFlight = 0, lastRead = performance.now()

  function close(status = 0) {
    if (closed) return
    closed = true
    session?.leave?.()
    port.postMessage({ status })
    port.close()
  }

  function send(packet) {
    if (inFlight >= 8) {
      // A discarded tab might never send a pagehide event.
      if (performance.now() - lastRead > 15000) close()
      return
    }
    inFlight++
    port.postMessage({ packet })
  }

  port.onmessageerror = () => close()
  port.addEventListener('close', () => close())
  port.onmessage = ({ data }) => {
    if (closed) return
    if (data?.type === 'leave') return close()
    if (!session) {
      race = rooms.get(data?.map)
      if (!race || data.type !== 'join') return close(400)
      session = race.connect(data.body, { send, close })
      if (!session.welcome) return close(session.status)
      return send(session.welcome)
    }
    if (data?.type === 'read') {
      lastRead = performance.now()
      inFlight = Math.max(0, inFlight - 1)
      return
    }
    if (data?.type !== 'input' || data.body?.key !== session.welcome.key ||
        race.input(data.body) !== 204) close(400)
  }
}
