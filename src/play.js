import { bindControls } from './input.js'
import { watchGraphics } from './loop.js'
import { advance } from './simulation.js'
import { HZ } from './movement.js'
import { renderer } from './render.js'
import { figures } from './runners.js'
import { updraftStyle } from './updraft.js'
import { relayStyle } from './relay.js'
import { arenas, colors, names, COOLDOWN, FRAME, isInvite } from './versus.js'
import { gameFor, step } from '../online/game.js'
import { invite } from './invite.js'
import { predictor, releaseLocal, sampleLocal, pack, reconcile, opponents } from './versus-client.js'
import { el, set, hud, lineup } from './versus-hud.js'
import { effects } from './versus-audio.js'
import { weapon } from './pulse.js'

const canvas = el('world')
const endpoint = document.querySelector('meta[name=room-server]').content
const audio = effects()
const maps = {
  relay:['01   /   Free-for-all','Control the sightlines. Use the corner lifts to flank.',
    { x:-7, y:3.55, z:11.6, yaw:.125, pitch:-.17 },relayStyle],
  sunwell:['02   /   Gate race','Follow the painted turns through all three gates.',
    { x:-3, y:.55, z:9.6, yaw:.04, pitch:-.14 },null],
  updraft:['03   /   Vertical race','Coast on launch. Run left and jump the final gap.',
    { x:-4.4, y:.88, z:13.6, yaw:.025, pitch:.13 },updraftStyle],
}
const notices = {
  connecting:['Connecting…','Opening a room on the Strafe Lab server.'],
  reconnecting:['Rejoining…','Your place is held for up to 30 seconds.'],
  offline:['Can’t connect.','Check your connection and try again. The room server may be at capacity.'],
  busy:['Rooms are busy.','Six matches can run at once. Try later or practice with bots.'],
  full:['Room full.','Both player spots are taken or held for a reconnect. Try again in 30 seconds.'],
  expired:['Invite expired.','Create a new room and send the new link to your friend.'],
  invalid:['Incomplete link.','Ask your friend for the entire invite, including the part after #.'],
  replaced:['Seat moved.','Your spot was reclaimed in another window.'],
  protocol:['Version mismatch.','Reload this page to get the latest game.'],
  limit:['Daily limit reached.','Rooms reset at midnight UTC. You can still practice here with bots.'],
  rate:['Sending too fast.','The server paused this connection. Try again shortly.'],
}

let mode, world, render, meshes, graphics, playing = false, client, socket, local
let me = 0, state, display, frameId = 0, last = 0, remainder = 0, fired = -Infinity
let locked = false, traces = [], copyTimer

function screen(id) {
  playing = id === 'hud'
  el('hud').hidden = !playing
  el('menu').hidden = el('wash').hidden = playing
  if (playing) return
  cancelAnimationFrame(frameId)
  frameId = 0
  input.stop()
  for (const name of ['choose','room','notice']) el(name).hidden = name !== id
  el('menu').scrollTop = 0
}

function notice(reason) {
  screen('notice')
  const [message,detail] = notices[reason] ?? notices.offline
  set('message',message)
  set('explain',detail)
  el('retry').hidden = !socket || !['offline','busy','full','rate'].includes(reason)
  set('cancel',reason === 'connecting' ? 'Cancel' : 'Choose another match')
}

function rebuild() {
  render = renderer(canvas,world.solids,maps[mode][3])
  meshes = figures(world)
}
function preview() {
  if (!graphics.ready || playing) return
  const camera = maps[mode][2], game = gameFor(mode)
  const actors = game.players.slice(2)
  if (mode === 'relay') {
    Object.assign(actors[0],{ x:-7.62,z:5.72,yaw:.42,stride:1,vx:5 })
    Object.assign(actors[1],{ x:1.55,z:2.77,yaw:-2.06,stride:2,vz:6 })
  } else {
    Object.assign(actors[0],{ x:.48,z:5,stride:1,vz:-6 })
    Object.assign(actors[1],{ x:1.35,z:3.9,stride:2,vz:-6 })
  }
  render(camera,camera,0,0,false,null,[meshes.party(actors,camera,game.frag,colors,[],0)])
}
function select(value) {
  if (mode !== value) {
    mode = value
    world = arenas.get(mode)
    if (graphics.ready) {
      render?.dispose()
      rebuild()
    }
  }
  for (const choice of document.querySelectorAll('[data-mode]')) {
    choice.setAttribute('aria-pressed',String(choice.dataset.mode === mode))
  }
  set('map',world.name)
  set('number',maps[mode][0])
  set('hint',maps[mode][1])
  set('detail',world.name+' · '+(mode === 'relay' ? 'Frag match' : 'Race'))
  canvas.setAttribute('aria-label',world.name+' first-person arena')
  preview()
}

function lobby(packet) {
  const result = packet.stage === 'result', paused = packet.stage === 'paused'
  const peer = packet.seats[1-me], ready = packet.seats[me] === 'ready'
  screen('room')
  set('title',paused ? 'Match paused.' : peer === 'open' ? 'Invite ready.' : 'Ready up.')
  const action = result ? 'rematch' : 'start'
  const waiting = peer === 'open' ? 'Send the link to your friend. Keep this tab open. Idle invites expire after 10 minutes.' :
    peer === 'away' ? 'Waiting up to 30 seconds for your friend to reconnect.' :
    ready ? 'Waiting for '+names[1-me]+' to get ready.' :
    'Both players must be ready to '+action+'.'
  set('status',local ? 'Bot practice · Local simulation' : waiting)
  lineup(packet,me,mode === 'relay')
  el('sharing').hidden = !!local || result || paused
  el('ready').hidden = paused
  set('ready',local ? 'Play again' : ready ? 'Cancel ready' : result ? 'Rematch' : 'Ready')
  el('ready').setAttribute('aria-pressed',String(ready))
  document.querySelector('#room .leave').textContent = local ? 'Choose another match' : 'Leave room'
  preview()
}

function startRound(packet) {
  const p = packet.players[me]
  input.stop()
  input.view.yaw = p.yaw
  input.view.pitch = p.pitch
  display = hud(world,me,!!local,audio.play)
  fired = -Infinity
  traces = []
  last = remainder = 0
  screen('hud')
  canvas.focus()
  if (!frameId) frameId = requestAnimationFrame(frame)
}

function received(packet, now) {
  const previous = state
  state = packet
  if (state.stage !== 'playing') {
    releaseLocal(client)
    return lobby(packet)
  }
  const fresh = !playing || previous?.round !== state.round
  if (fresh) startRound(packet)
  reconcile(client,packet,now)
  const self = packet.players[me], before = previous?.players?.[me]
  if (!fresh && before && before.generation !== self.generation) {
    input.clear()
    input.view.yaw = self.yaw
    input.view.pitch = self.pitch
    fired = -Infinity
  }
  if (!fresh && before?.grounded && self.vy > 8) audio.play('pad')
  display.frame(packet,now)
  traces.push(...packet.effects)
}

function connect(room = null) {
  socket = invite(endpoint,room,mode,{
    status:notice, frame:received,
    join(key,value,id) {
      me = id
      state = null
      client = predictor(value,id)
      select(value)
      const link = new URL('play.html',location.href)
      link.hash = key
      history.replaceState(null,'',link)
      el('address').value = link.href
    },
    latency(ms) { set('ping',Math.round(ms)+' ms') },
  })
}

function practice() {
  me = 0
  local = gameFor(mode,true)
  state = local
  startRound(local)
  display.frame(local,performance.now())
}

function leave() {
  socket?.leave()
  socket = local = client = state = null
  screen('choose')
  history.replaceState(null,'','play.html')
  preview()
}

function mute() {
  const muted = audio.toggle()
  el('mute').setAttribute('aria-pressed',String(muted))
  set('mute',muted ? 'Sound off' : 'Sound on')
}

const input = bindControls(canvas,{
  fire:true,
  enabled:() => playing && graphics.ready,
  wake:() => {},
  mode:value => { locked = value === 'locked' },
  pause() {
    locked = false
    if (client && playing) {
      releaseLocal(client)
      socket.send({ type:'release' })
    }
  },
  actions:{ KeyH:() => display.toggleHelp(), KeyN:() => display.toggleNet(), KeyM:mute },
})

function frame(now) {
  frameId = 0
  if (!playing || !graphics.ready) return
  const elapsed = last ? (now-last)/1000 : 0
  last = now
  const self = state.players[me]
  remainder = advance(remainder,elapsed,() => {
    const cmd = input.sample()
    if (state.tick < 0 || self.out || self.finish) {
      if (!local) return
    } else {
      const body = local ? self : client.predicted
      if (cmd.jump && body.grounded) audio.play('jump')
      if (cmd.fire && mode === 'relay' && now-fired >= COOLDOWN*1000/HZ) {
        audio.play('fire')
        fired = now
      }
      if (!local) sampleLocal(client,cmd,now)
    }
    if (local) {
      const life = self.generation, ground = self.grounded
      step(local,[cmd])
      if (life !== self.generation) {
        input.clear()
        input.view.yaw = self.yaw
        input.view.pitch = self.pitch
      }
      if (ground && self.vy > 8) audio.play('pad')
      if (state.done || state.tick%FRAME === 0) {
        display.frame(state,now)
        traces.push(...state.effects)
      }
      if (state.done) return false
    }
  })
  if (local?.done) return lobby({ ...state, seats:[], stage:'result' })
  if (client) {
    const batch = pack(client)
    if (batch && !socket.send(batch)) return socket.retry()
  }
  const eye = client ? client.predicted : self
  const others = client ? opponents(client,now) : state.players
  traces = traces.filter(shot => state.tick-shot.tick <= 10)
  const frag = mode === 'relay'
  const actors = meshes.party(others,eye,frag,colors,traces,state.tick)
  const gun = frag && !self.out ? weapon(now,fired,eye.stride,Math.hypot(eye.vx,eye.vz)) : null
  render(eye,input.view,self.score,self.score,false,null,[actors],state.tick/HZ,gun)
  display.draw(state,eye,input.view,others,now,client,locked)
  frameId = requestAnimationFrame(frame)
}

async function copy() {
  const address = el('address')
  try {
    await navigator.clipboard.writeText(address.value)
    set('copy','Copied!')
  } catch {
    address.select()
    set('copy','Press ⌘/Ctrl+C')
  }
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => set('copy','Copy invite'),2400)
}

function start() {
  graphics = watchGraphics(canvas,input,rebuild,() => {
    last = 0
    if (playing && !frameId) frameId = requestAnimationFrame(frame)
    else preview()
  })
  select('relay')
  window.addEventListener('resize',preview)
  window.addEventListener('hashchange',() => location.reload())
  for (const choice of document.querySelectorAll('[data-mode]')) {
    choice.addEventListener('click',() => select(choice.dataset.mode))
  }
  for (const button of document.querySelectorAll('.leave')) button.addEventListener('click',leave)
  el('create').addEventListener('click',() => { audio.enable(); connect() })
  el('solo').addEventListener('click',() => { audio.enable(); practice() })
  el('copy').addEventListener('click',copy)
  el('address').addEventListener('click',e => e.target.select())
  el('ready').addEventListener('click',() => {
    audio.enable()
    if (local) return practice()
    socket.send({ type:'ready', value:state.seats[me] !== 'ready' })
  })
  el('retry').addEventListener('click',() => socket.retry())
  el('mute').addEventListener('click',mute)
  // On a cold load, the HTML can arrive well before the module graph.
  // Only offer the controls once every listener and the renderer are ready.
  el('loading')?.remove()
  const key = location.hash.slice(1)
  if (key) isInvite(key) ? connect(key) : notice('invalid')
  else el('choose').hidden = false
}

try { start() }
catch (error) {
  el('error').hidden = false
  set('error',error.message)
  el('menu').hidden = true
}
