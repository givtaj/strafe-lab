import { HZ } from './movement.js'
import { EVERY } from './race.js'

const lime = '#e4ff39', cyan = '#59e1df', amber = '#ffaf54', purple = '#d3b6ff'

function line(c,x,y,u,v,color,width=1) {
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u,v)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function dot(c,x,y,r,color,outline=false) {
  c.beginPath()
  c.arc(x,y,r,0,Math.PI*2)
  if (outline) {
    c.strokeStyle = color
    c.lineWidth = 1.4
    c.stroke()
  } else {
    c.fillStyle = color
    c.fill()
  }
}

function map(c, local, other, view, client, yaw, ghost) {
  const { bot } = view
  const { gates, pickups, pads, solids } = client.world
  const runners = [local,other,bot,...pickups].filter(Boolean)
  const lo = pads.length ? -14 : Math.min(...runners.map(p => p.z))
  const hi = pads.length ? 14 : Math.max(...runners.map(p => p.z))
  const scale = Math.min(9,124 / (hi-lo+2))
  const x = u => 106 + u*scale
  const z = v => 72 + (v - (lo+hi)*.5)*scale
  c.fillStyle = '#091721'
  c.fillRect(0,0,212,144)
  for (let u=-10; u<=10; u+=2) line(c,x(u),0,x(u),144,'#213946')
  for (let v=-38; v<=14; v+=2) line(c,0,z(v),212,z(v),'#213946')
  c.fillStyle = '#455f6d'
  for (const { min, max, material } of solids) {
    if (material === 'deck' || material === 'floor' || material === 'iron' && min[1]) continue
    c.fillStyle = material === 'span' ? '#1b5266' : material === 'crown' ? '#673751' : '#455f6d'
    c.fillRect(x(min[0]),z(min[2]),(max[0]-min[0])*scale,(max[2]-min[2])*scale)
  }
  for (const p of pads) dot(c,x(p.x),z(p.z),p.radius*scale,cyan,true)
  for (const [i,gate] of gates.entries()) {
    if (pads.length) {
      c.font = 'bold 12px monospace'
      c.textAlign = 'center'
      c.fillStyle = client.latest.runners[client.id].passed===i ? lime : '#edf3ff'
      c.fillText('0'+(i+1),x(gate.x),z(gate.z)+4)
      c.textAlign = 'left'
    } else line(c,x(gate.trigger.min[0]),z(gate.z),x(gate.trigger.max[0]),z(gate.z),'#95aab080',2)
  }
  const route = !bot.blocked ? pickups.slice(0,2) : pads.length ?
    [pickups[1-bot.outer],pickups[2],gates[0],pickups[bot.outer]] :
    [pickups[0],pickups[2],pickups[1]]
  c.setLineDash([2,3])
  for (let i=1; i<route.length; i++) {
    line(c,x(route[i-1].x),z(route[i-1].z),x(route[i].x),z(route[i].z),amber)
  }
  if (bot.blocked) line(c,x(pickups[0].x),z(pickups[0].z),x(pickups[1].x),z(pickups[1].z),'#ff6655',2)
  c.setLineDash([])
  for (const [i,p] of pickups.entries()) dot(c,x(p.x),z(p.z),3.2,i === bot.target ? amber : '#99a8af',true)

  const latest = client.latest, remoteId = 1 - client.id
  for (const packet of client.history.slice(-10)) {
    if (packet.tick > view.tick) break
    const remote = packet.runners[remoteId]
    if (remote && remote.generation === other?.generation) dot(c,x(remote.x),z(remote.z),1.2,cyan+'a8')
    dot(c,x(packet.bot.x),z(packet.bot.z),1.2,amber+'a8')
  }
  for (const [p,color] of [[latest.runners[client.id],lime],[latest.runners[remoteId],cyan],[latest.bot,amber]]) {
    if (p) dot(c,x(p.x),z(p.z),5.4,color,true)
  }
  if (ghost) dot(c,x(view.ghost.x),z(view.ghost.z),4,purple)
  if (other) dot(c,x(other.x),z(other.z),3.6,cyan)
  c.save()
  c.translate(x(bot.x),z(bot.z))
  c.rotate(Math.PI/4)
  c.fillStyle = amber
  c.fillRect(-3.3,-3.3,6.6,6.6)
  c.restore()
  c.save()
  c.translate(x(local.x),z(local.z))
  c.rotate(yaw)
  c.fillStyle = lime
  c.beginPath()
  c.moveTo(0,-7)
  c.lineTo(-5,5)
  c.lineTo(0,3)
  c.lineTo(5,5)
  c.closePath()
  c.fill()
  c.restore()
  c.fillStyle = '#ccdce3'
  c.font = '10px monospace'
  c.fillText('2 m',6,132)
  line(c,6,137,6+scale*2,137,'#ccdce3',1.5)
}

// Horizontal spacing is proportional to send time. A lost snapshot leaves a
// hole in the row. The lime needle is the actual remote rendering time.
function timeline(c, history, view, smooth, inspecting) {
  c.clearRect(0,0,310,43)
  const end = history.at(-1).tick, span = HZ * .3
  const x = t => 298 + (t - end)*286/span
  line(c,12,16,298,16,'#3f5964',2)
  for (let k=end; k>=end-span; k-=EVERY) {
    line(c,x(k),9,x(k),22,'#345565')
  }
  if (smooth) line(c,x(view.start),16,x(view.end),16,cyan,4)
  for (const frame of history) {
    if (frame.tick < end-span) continue
    const active = frame.tick === view.start || frame.tick === view.end
    dot(c,x(frame.tick),16,active ? 5 : 3.3,active ? cyan : '#77939f')
  }
  line(c,x(view.tick),4,x(view.tick),27,lime,2)
  c.fillStyle = lime
  c.fillRect(x(view.tick)-3,3,6,4)
  c.fillStyle = '#b7ccd5'
  c.textAlign = 'left'
  c.font = '12px monospace'
  c.fillText('−300 ms',8,38)
  c.textAlign = 'right'
  c.fillText('Latest t' + end,303,38)
  if (!inspecting) {
    c.textAlign = 'center'
    c.fillStyle = lime
    c.fillText(smooth ? Math.round((end-view.tick)*1000/HZ) + ' ms back' : 'Buffer off',132,38)
  }
}

// Sample both streams on the same display frame. The raw trace jumps at
// packet boundaries. The other trace uses exactly the pose drawn in WebGL.
function motionPlot(c) {
  const points = []
  return function plot(client, view, watchPlayer) {
    const now = client.lastRender, id = 1 - client.id
    const last = client.latest
    const peer = last.runners[id], shown = view.runners[id]
    const axis = client.world.pads.length ? 'y' : 'x'
    points.push({ now, bot: last.bot[axis], drawnBot: view.bot[axis], player: peer?.[axis],
      drawnPlayer: shown?.[axis], generation: peer?.generation, drawnGeneration: shown?.generation })
    while (points[0].now < now - 2000) points.shift()
    const raw = watchPlayer ? 'player' : 'bot'
    const rendered = watchPlayer ? 'drawnPlayer' : 'drawnBot'
    let min = Infinity, max = -Infinity
    for (const p of points) {
      for (const key of [raw,rendered]) {
        if (p[key] == null) continue
        min = Math.min(min, p[key])
        max = Math.max(max, p[key])
      }
    }
    min = Math.floor(Math.min(0,min))
    max = Math.ceil(Math.max(0,max))
    if (max - min < 2) { min--; max++ }
    const x = t => 307 - 279*(now-t)/2000
    const y = v => 55 - 49*(v-min)/(max-min)
    c.clearRect(0,0,310,61)
    for (let i=0; i<=4; i++) line(c,x(now-i*500),4,x(now-i*500),57,'#223947')
    for (const level of [min,0,max]) line(c,28,y(level),307,y(level),'#284653')
    c.fillStyle = '#adcad5'
    c.textAlign = 'right'
    c.font = '12px monospace'
    c.fillText(max,23,11)
    c.fillText(min,23,58)
    for (const key of [raw,rendered]) {
      const step = key === raw
      const epoch = step ? 'generation' : 'drawnGeneration'
      let prev
      c.beginPath()
      for (const p of points) {
        if (p[key] == null) { prev = null; continue }
        const u = x(p.now), v = y(p[key])
        if (!prev || (watchPlayer && prev[epoch] !== p[epoch])) c.moveTo(u,v)
        else {
          if (step) c.lineTo(u,y(prev[key]))
          c.lineTo(u,v)
        }
        prev = p
      }
      c.strokeStyle = step ? '#ffc56d' : cyan
      c.lineWidth = step ? 1.65 : 2
      c.stroke()
      if (prev) dot(c,x(prev.now),y(prev[key]),2.6,c.strokeStyle)
    }
  }
}

export function displays() {
  const plan = document.getElementById('radar').getContext('2d')
  const rail = document.getElementById('rail').getContext('2d')
  const trace = document.getElementById('motion').getContext('2d')
  const plot = motionPlot(trace)
  plan.scale(2,2)
  rail.scale(2,2)
  trace.scale(2,2)
  return (local, other, view, client, yaw, opts, smooth) => {
    map(plan,local,other,view,client,yaw,opts.ghost)
    timeline(rail,client.history,view,smooth,opts.inspect)
    if (!opts.inspect) plot(client,view,opts.trackPeer)
  }
}
