import { arenas, PROTOCOL, isInvite } from './versus.js'

const key = room => 'strafe.invite.'+room
function take(room) {
  try {
    const saved = sessionStorage.getItem(key(room))
    sessionStorage.removeItem(key(room))
    if (isInvite(saved)) return saved
  } catch { /* The same tab can still reconnect without storage. */ }
  return null
}

// The room key travels in the fragment and first socket frame only.
// Store the private seat ticket on departure to avoid duplicating a live
// seat when opening the link in a second tab of the same browser.
export function invite(endpoint, room, mode, events) {
  let socket, timeout, pulse, timer, ticket = room && take(room)
  let attempts = 0, last = 0, ping = 0

  function send(data) {
    if (socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 32768) return false
    socket.send(JSON.stringify(data))
    return true
  }

  function stop() {
    clearInterval(pulse)
    clearTimeout(timeout)
    clearTimeout(timer)
    const previous = socket
    socket = null
    previous?.close()
  }

  function lost(reason) {
    stop()
    if (room && ticket && !reason && ++attempts <= 3) {
      events.status('reconnecting')
      timer = setTimeout(connect,500 * 2**attempts)
    } else {
      events.status(reason || 'offline')
    }
  }

  function connect() {
    stop()
    events.status(attempts ? 'reconnecting' : 'connecting')
    const channel = socket = new WebSocket(endpoint)
    timeout = setTimeout(() => lost(),8000)
    channel.onopen = () => {
      if (socket !== channel) return
      send(room ? { type:'join', version:PROTOCOL, room, resume:ticket } :
        { type:'create', version:PROTOCOL, mode })
    }
    channel.onclose = () => {
      if (socket === channel) lost()
    }
    channel.onmessage = event => {
      if (socket !== channel) return
      last = performance.now()
      let data
      try { data = JSON.parse(event.data) } catch { return lost('protocol') }
      if (data.type === 'error') return lost(data.reason)
      if (data.type === 'welcome') {
        if (data.version !== PROTOCOL || (room && room !== data.room) ||
            !isInvite(data.room) || !isInvite(data.ticket) ||
            !arenas.has(data.mode) || ![0,1].includes(data.id)) return lost('protocol')
        clearTimeout(timeout)
        room = data.room
        ticket = data.ticket
        attempts = 0
        events.join(room,data.mode,data.id)
        function heartbeat() {
          ping = performance.now()
          if (ping-last > 9000 || !send({ type:'ping' })) lost()
        }
        pulse = setInterval(heartbeat,2000)
        heartbeat()
      } else if (data.type === 'pong') {
        events.latency(last-ping)
      } else if (data.type === 'frame') {
        try { events.frame(data,last) }
        catch { lost('protocol') }
      }
    }
  }

  function hide() {
    if (room && ticket) {
      try { sessionStorage.setItem(key(room),ticket) } catch { /* Optional. */ }
    }
    stop()
  }
  function show(event) {
    if (!event.persisted) return
    if (room) take(room)
    connect()
  }
  window.addEventListener('pagehide',hide)
  window.addEventListener('pageshow',show)
  function leave() {
    window.removeEventListener('pagehide',hide)
    window.removeEventListener('pageshow',show)
    send({ type:'leave' })
    stop()
  }
  connect()
  return { send, leave, retry() { attempts = 0; connect() } }
}
