import { DurableObject } from 'cloudflare:workers'
import { Hub, MAX_SOCKETS } from './hub.js'
import { budget } from './limits.js'

const reject = status => new Response(null,{ status, headers:{ 'Cache-Control':'no-store' } })

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (request.method !== 'GET' || url.pathname !== '/v1/play' || url.search) return reject(404)
    if (request.headers.get('Origin') !== env.SITE_ORIGIN) return reject(403)
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return reject(426)
    const { success } = await env.OPENS.limit({ key:'strafe-lab-v1' })
    if (!success) return reject(429)
    const id = env.ROOMS.idFromName('invites-v1')
    return env.ROOMS.get(id).fetch(request)
  },
}

// One small hub bounds concurrent active time. Standard WebSockets keep
// the object awake for the shared clock, including short reconnects.
// After the last invite expires there is no timer, alarm or open socket.
export class MatchHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx,env)
    this.hub = new Hub(() => crypto.randomUUID())
    this.allow = budget(ctx.storage.kv)
    this.timer = null
  }

  pulse() {
    clearTimeout(this.timer)
    const active = this.hub.update(Date.now())
    if (this.hub.rooms.size || this.hub.peers.size) {
      this.timer = setTimeout(() => this.pulse(),active ? 16 : 500)
    } else {
      this.timer = null
    }
  }

  fetch() {
    const now = Date.now()
    if (this.hub.peers.size >= MAX_SOCKETS || !this.allow(now,true)) return reject(429)
    const [client,socket] = Object.values(new WebSocketPair())
    const peer = this.hub.open(socket,now)
    socket.accept()
    socket.addEventListener('message', event => {
      const time = Date.now()
      if (!this.allow(time)) return this.hub.close(peer,time,'limit')
      const game = peer.room?.game
      this.hub.receive(peer,event.data,time)
      if (peer.room?.game && peer.room.game !== game) this.pulse()
    })
    for (const name of ['close','error']) {
      socket.addEventListener(name,() => this.hub.close(peer,Date.now()))
    }
    if (this.timer === null) this.pulse()
    return new Response(null,{ status:101, webSocket:client })
  }
}
