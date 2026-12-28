import { gateSolids, gates, gateRoute } from './course.js'
import { HZ } from './movement.js'
import { INTERVAL } from './prediction.js'

const lime = '#e4ff39', cyan = '#59e1df', amber = '#ffc56d', coral = '#ff866e'
const grid = '#213946'
const span = 4 * HZ

function surface(id) {
  const canvas = document.getElementById(id)
  const ctx = canvas.getContext('2d')
  ctx.scale(2,2)
  return [ctx, canvas.width/2, canvas.height/2]
}

function line(c, x,y, u,v, color, width = 1) {
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u,v)
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}

function dot(c, x,y, radius, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x,y,radius,0,2*Math.PI)
  c.fill()
}

// Each dot represents an actual queued item. Its position uses the delivery
// time assigned at send time, even while the user changes the RTT slider.
function traffic([c,w,h], s) {
  c.clearRect(0,0,w,h)
  const right = w-9, top = 9, bottom = h-9
  for (const [a,b,y,color] of [[9,right,top,lime],[right,9,bottom,amber]]) {
    line(c,a,y,b,y,grid,2)
    const offset = a < b ? -5 : 5
    for (const dy of [-3,3]) line(c,b+offset,y+dy,b,y,color,1.3)
  }
  for (const { input, due } of s.commands) {
    const t = Math.min(1, (s.time-input.id) / Math.max(1, due-input.id))
    const u = 9 + t*(w-18)
    // Highlight every sixth input so a constant-rate stream shows motion.
    if (input.id % INTERVAL === 0) dot(c,u,top,4.6,'#e4ff3966')
    dot(c,u,top,2.1,lime)
  }
  c.fillStyle = amber
  for (const { packet, due } of s.snapshots) {
    const t = (s.time-packet.tick) / (due-packet.tick)
    c.fillRect(right-t*(w-18)-3,bottom-3,6,6)
  }
  if (s.lastDrop !== null && s.time-s.lastDrop < HZ/8) {
    for (const d of [-4,4]) line(c,right-18,bottom+d,right-10,bottom-d,coral,2)
  }
}

// North is -Z. Follow the midpoint of the three positions, leaving enough
// room on the grid to see a long gap after a lost packet.
function radar([c,w,h], s, yaw, samples, preview) {
  const p = preview?.player ?? s.predicted, a = s.server.run.player, b = s.confirmed.player
  const end = preview ? s.replay.at(-1).player : p
  const x0 = Math.min(p.x,a.x,b.x,end.x), x1 = Math.max(p.x,a.x,b.x,end.x)
  const z0 = Math.min(p.z,a.z,b.z,end.z), z1 = Math.max(p.z,a.z,b.z,end.z)
  const scale = Math.min(20,(w-32)/(x1-x0),(h-32)/(z1-z0))
  const left = (x0+x1-w/scale)/2, top = (z0+z1-h/scale)/2
  const x = u => (u-left)*scale, y = v => (v-top)*scale
  c.fillStyle = '#091721'
  c.fillRect(0,0,w,h)
  for (let i=Math.ceil(left); x(i)<w; i++) line(c,x(i),0,x(i),h,grid,.65)
  for (let i=Math.ceil(top); y(i)<h; i++) line(c,0,y(i),w,y(i),grid,.65)
  c.fillStyle = '#526570'
  for (const { min, max, material } of gateSolids) {
    if (material === 'deck' || min[1] > 0) continue
    c.fillRect(x(min[0]),y(min[2]),(max[0]-min[0])*scale,(max[2]-min[2])*scale)
  }
  c.beginPath()
  for (const [u,v] of gateRoute) c.lineTo(x(u),y(v))
  c.setLineDash([3,5])
  c.lineWidth = 1.5
  c.strokeStyle = '#b0bfc066'
  c.stroke()
  c.setLineDash([])
  for (const [i, { z, trigger }] of gates.entries()) {
    line(c,x(trigger.min[0]),y(z),x(trigger.max[0]),y(z),
      i === s.confirmed.entries.length ? lime : '#617583',2)
  }
  if (preview) {
    for (const step of s.replay) {
      const applied = !step.input || step.input.id <= (preview.input?.id ?? 0)
      dot(c,x(step.player.x),y(step.player.z),1.8,applied ? lime : '#758997')
    }
  } else {
    for (let i=Math.max(0, samples.length-90); i<samples.length; i+=4) {
      const pt = samples[i]
      dot(c,x(pt.x),y(pt.z),1.25,'#e4ff3999')
    }
    line(c,x(p.x),y(p.z),x(a.x),y(a.z),lime,1.6)
    line(c,x(a.x),y(a.z),x(b.x),y(b.z),amber,1.6)
  }
  // Different shapes and sizes remain legible even when all three coincide.
  c.strokeStyle = amber
  c.lineWidth = 2
  c.strokeRect(x(b.x)-8,y(b.z)-8,16,16)
  dot(c,x(a.x),y(a.z),6,cyan)
  dot(c,x(a.x),y(a.z),3.7,'#08242e')
  c.save()
  c.translate(x(p.x),y(p.z))
  c.rotate(yaw)
  c.beginPath()
  c.moveTo(0,-7)
  c.lineTo(5,5)
  c.lineTo(0,3)
  c.lineTo(-5,5)
  c.closePath()
  c.strokeStyle = '#07151c'
  c.lineWidth = 1.2
  c.stroke()
  c.fillStyle = lime
  c.fill()
  c.restore()
  c.fillStyle = '#cee3eb'
  c.font = '10px monospace'
  c.fillText('1 m',9,h-11)
  line(c,9,h-6,9+scale,h-6,'#cee3eb',1.5)
}

function graph([c,w,h], samples, key, limit, color) {
  c.clearRect(0,0,w,h)
  const base = h-4, start = 32
  const x = i => w-3-(samples.length-1-i)*(w-3-start)/span
  const y = value => base-value/limit*(base-5)
  for (let i=0; i<=4; i++) {
    const u = start+i*(w-3-start)/4
    line(c,u,3,u,base,grid)
  }
  for (let i=0; i<=2; i++) line(c,start,y(limit*i/2),w-3,y(limit*i/2),grid)
  c.fillStyle = '#a4bbc8'
  c.font = '10px monospace'
  c.textAlign = 'right'
  c.fillText(String(limit),start-5,10)
  c.fillText('0',start-5,base+1)
  if (!samples.length) return
  c.beginPath()
  for (const [i, sample] of samples.entries()) c.lineTo(x(i),y(sample[key]))
  c.lineWidth = 1.6
  c.strokeStyle = color
  c.stroke()
  if (key === 'age') {
    c.lineTo(w-3,base)
    c.lineTo(x(0),base)
    c.fillStyle = color + '21'
    c.fill()
  } else {
    for (const [i, sample] of samples.entries()) {
      if (sample[key] > 0) dot(c,x(i),y(sample[key]),2.6,color)
    }
  }
  dot(c,w-3,y(samples.at(-1)[key]),2.2,color)
}

export function instruments() {
  const packets = surface('packets'), plan = surface('radar')
  const ages = surface('ages'), errors = surface('errors')
  const samples = []
  let dirty = true, peak = 0

  return {
    reset() { samples.length = 0; dirty = true },
    sample(s) {
      samples.push({
        x: s.predicted.x, z: s.predicted.z,
        age: (s.time - s.confirmed.tick)*1000/HZ,
        correction: s.accepted ? s.correction : 0,
      })
      if (samples.length > span) samples.shift()
      dirty = true
    },
    draw(s, yaw, preview) {
      radar(plan, s, yaw, samples, preview)
      if (dirty) {
        let age = 0
        peak = 0
        for (const sample of samples) {
          age = Math.max(age, sample.age)
          peak = Math.max(peak, sample.correction)
        }
        graph(ages, samples, 'age', Math.max(50, Math.ceil(age/50)*50), amber)
        graph(errors, samples, 'correction', Math.max(.5, Math.ceil(peak*2)/2), coral)
        traffic(packets, s)
        dirty = false
      }
      return peak
    },
  }
}
