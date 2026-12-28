import { EYE, HZ } from './movement.js'
import { colors, names, standings, limit, TARGET } from './versus.js'
import { visible } from '../online/combat.js'

export const el = id => document.getElementById(id)
export function set(id, text) {
  const node = el(id)
  if (node.textContent !== text) node.textContent = text
}
const color = id => '#'+colors[id].toString(16).padStart(6,'0')
const seconds = ticks => (ticks/HZ).toFixed(3)+'s'
const format = (p, frag) => frag ? String(p.score) : (p.finish ? seconds(p.finish) : p.score+'/3')
const tag = id => id >= 2 ? 'Bot' : 'Player'
function node(tag, text = '') {
  const result = document.createElement(tag)
  result.textContent = text
  return result
}

export function lineup(frame, me, frag) {
  const result = frame.stage === 'result'
  const list = result ? standings(frame.players,frag) : names.map((_,id) => ({ id }))
  const states = { here:'In room', open:'Waiting', away:'Reconnecting', ready:'Ready' }
  const lines = list.map((p,i) => {
    const id = p.id, row = node('li')
    row.style.setProperty('--color',color(id))
    const name = (result ? (i+1)+'. ' : '') + names[id]
    const ready = frame.seats[id] === 'ready'
    const status = result ? format(p,frag)+(frag ? p.score === 1 ? ' frag' : ' frags' : '') :
      id >= 2 ? 'Ready' : states[frame.seats[id]]
    row.append(node('i'),node('span',name),node('small',id === me ? 'You' : tag(id)))
    if (result && ready) row.append(node('small','Ready'))
    row.append(node('b',status))
    return row
  })
  el('lineup').replaceChildren(...lines)
  if (result) {
    const [a,b] = list
    const draw = a.score === b.score && (frag ? a.deaths === b.deaths : a.finish === b.finish)
    set('title',draw ? 'Draw.' : a.id === me ? 'You won!' : names[a.id]+' wins.')
  }
}

function raceHint(mode, p) {
  if (p.finish) return 'Finished · '+seconds(p.finish)
  if (mode === 'sunwell') return ['01 · Straight ahead','02 · Left lane','03 · Right lane'][p.score]
  if (!p.grounded && p.score < 2) return 'Coast · Release movement keys'
  if (p.score === 0) return '01 · Take the center pad'
  if (p.y < 3.6) return 'Use a return pad'
  if (p.score === 1) return '02 · Right pad on the span'
  if (p.y === 3.6) return '03 · Left pad on the span'
  if (p.grounded && p.x < 1.15 && p.x > -1.35 && p.vx < -5.8) return 'Jump now!'
  return '03 · Run left and jump the gap'
}

// Project the overhead labels with the same vertical field of view as the
// WebGL pass. A wall hides the label along with the opponent.
function labels(nodes, world, eye, view, players) {
  const sin = Math.sin(view.yaw), cos = Math.cos(view.yaw)
  const tilt = Math.sin(view.pitch), level = Math.cos(view.pitch)
  const scale = innerHeight/(2*Math.tan(Math.PI/5))
  for (const [i,label] of nodes.entries()) {
    const p = players[i]
    label.hidden = true
    if (!p || p.out || p.id === eye.id || p.finish) continue
    const x = p.x-eye.x, y = p.y+2.18-eye.y-EYE, z = p.z-eye.z
    const ahead = x*sin-z*cos, d = ahead*level+y*tilt
    if (d < 1.45 || !visible(world,eye,p)) continue
    label.style.left = (innerWidth/2+scale*(x*cos+z*sin)/d)+'px'
    label.style.top = (innerHeight/2-scale*(y*level-tilt*ahead)/d)+'px'
    label.hidden = false
  }
}

export function hud(world, me, solo, sound) {
  const frag = world.id === 'relay'
  const badges = names.map((name,i) => {
    const text = node('span',name)
    text.style.color = color(i)
    return text
  })
  el('labels').replaceChildren(...badges)
  el('feed').replaceChildren()
  set('goal',frag ? 'First to '+TARGET : world.name+' race')
  set('stat',frag ? 'Health' : world.id === 'updraft' ? 'Landings' : 'Gates')
  set('ping',solo ? 'Practice' : 'Online')
  const rows = new Map()
  let lastEffect = -1, lastCount, noteUntil = 0, hitAt = -Infinity, hurtAt = -Infinity, angle = 0
  let kills = [], score = 0, help = false, net = false
  el('net').hidden = true
  const keys = 'Click to aim · WASD move · Space jump · '+(frag ? 'Click or F fire · ' : '')+'Esc release'
  function frame(state, now) {
    const { tick, players } = state, self = players[me]
    const sorted = standings(players,frag)
    if (!rows.size) {
      el('scores').replaceChildren()
      for (const { id } of sorted) {
        const row = node('div')
        row.className = id === me ? 'me' : ''
        row.style.setProperty('--color',color(id))
        row.append(node('i'),node('span',names[id]),node('small',id === me ? 'You' : id >= 2 ? 'Bot' : ''),node('b'))
        rows.set(id,row)
        el('scores').append(row)
      }
    }
    for (const [rank,p] of sorted.entries()) {
      const row = rows.get(p.id)
      row.style.order = rank
      row.lastChild.textContent = format(p,frag)
    }
    const count = tick < 0 ? Math.ceil(-tick/HZ) : 0
    if (lastCount !== count && tick < 6) sound(count ? 'count' : 'go')
    lastCount = count
    let cue = frag ? 'Pulse · Hold to fire' : raceHint(world.id,self)
    if (self.shield > tick && tick > 0) cue = 'Shield · Fire to drop'
    set('cue',cue)
    set('value',frag ? String(self.hp) : self.score+'/3')
    for (const [i,bar] of Array.from(el('meter').children).entries()) {
      bar.hidden = !frag && i === 3
      bar.classList.toggle('on',i < (frag ? self.hp/25 : self.score))
    }
    let heading = count ? String(count) : tick < 70 ? 'Go!' : ''
    let subtitle = count ? keys : ''
    if (self.out) {
      heading = 'Respawn'
      subtitle = ((self.out-tick)/HZ).toFixed(1)+' s'
    } else if (self.finish) {
      heading = seconds(self.finish)
      subtitle = 'Finished · Waiting for the other racers'
    }
    set('announce',heading)
    set('sub',subtitle)
    if (!frag && self.score > score) {
      set('feedback',self.finish ? 'Finish' : 'Checkpoint '+self.score+'  /  3')
      noteUntil = now+1000
      score = self.score
      sound('go')
    }
    if (tick <= lastEffect) return
    for (const shot of state.effects) {
      if (shot.tick <= lastEffect) continue
      if (shot.by !== me) sound('remote')
      if (shot.target === me) {
        angle = Math.atan2(shot.from[0]-self.x,self.z-shot.from[2])
        hurtAt = now
        sound('hurt')
      }
      if (shot.by === me && shot.target !== null) {
        hitAt = now
        sound(shot.frag ? 'frag' : 'hit')
        set('feedback',shot.frag ? 'Frag  +1  ·  '+names[shot.target] : '25')
        noteUntil = now+(shot.frag ? 1200 : 240)
      }
      if (shot.frag) {
        const row = node('div')
        const who = node('b',names[shot.by]), whom = node('b',names[shot.target])
        who.style.color = color(shot.by)
        whom.style.color = color(shot.target)
        row.append(who,'  →  ',whom)
        el('feed').prepend(row)
        kills.push({ row, until:now+3500 })
      }
    }
    lastEffect = tick
  }

  function draw(state, eye, view, others, now, client, locked) {
    const { tick } = state
    const remaining = Math.ceil((limit(world.id)-Math.max(0,tick))/HZ)
    set('time',Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0'))
    set('speed',Math.hypot(eye.vx,eye.vz).toFixed(1)+' m/s')
    while (kills.length && (kills[0].until < now || kills.length > 3)) kills.shift().row.remove()
    el('feedback').hidden = now >= noteUntil
    el('damage').style.opacity = Math.max(0,1-(now-hurtAt)/330)
    el('direction').style.opacity = Math.max(0,1-(now-hurtAt)/920)
    el('direction').style.transform = 'rotate('+(angle-view.yaw)+'rad)'
    el('hit').style.opacity = Math.max(0,1-(now-hitAt)/220)
    el('help').hidden = locked && !help || tick < 0
    set('help',help ? keys+' · N network · M sound' :
      'Click to aim or drag · '+(frag ? 'F fire · ' : '')+'H controls · N stats')
    labels(badges,world,eye,view,others)
    if (net) {
      const stats = client ?
        'ACK      '+(client.wait == null ? '—' : Math.round(client.wait)+' ms')+'\n'+
        'PENDING  '+client.pending.length+'\n'+
        'REPLAY Δ '+client.correction.toFixed(3)+' m\nREMOTE   80 ms buffer' :
        'LOCAL    120 Hz'
      set('net','TICK     '+tick+'\n'+stats+'\nXYZ      '+[eye.x,eye.y,eye.z].map(v=>v.toFixed(2)).join(' '))
    }
  }
  return { frame, draw, toggleHelp() { help = !help },
    toggleNet() { net = !net; el('net').hidden = !net } }
}
