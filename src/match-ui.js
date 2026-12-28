import { HZ } from './movement.js'
import { contains } from './gates.js'
import { gap } from './playback.js'
import { displays } from './match-map.js'

export const byId = id => document.getElementById(id)
export function set(id, text) {
  const element = byId(id)
  if (element.textContent !== text) element.textContent = text
}
export function pressed(id, on) {
  const node = byId(id)
  if (node.getAttribute('aria-pressed') !== String(on)) node.setAttribute('aria-pressed',String(on))
}

const seconds = ticks => (ticks/HZ).toFixed(3) + ' s'
const position = p => p ? [p.x,p.z].map(v => v.toFixed(2).padStart(6)).join(' ') : '     —      —'
const ms = value => Math.round(value) + ' ms'
function result(runner, world) {
  if (!runner) return 'Waiting'
  if (runner.drill) return 'Strafe drill'
  return runner.finish ? seconds(runner.ticks) : runner.passed + '/' + world.gates.length +
    (world.pads.length ? ' beacons' : ' gates')
}

// A direction relative to the camera, so the prompt also works after
// turning to look down the balcony. The coach never steers or jumps.
const directions = ['W','W+D','D','S+D','S','S+A','A','W+A']
export function routeCue(me, p, yaw, world) {
  if (!p.grounded || me.drill || me.finish) return null
  const next = world.gates[me.passed]
  if (next && contains(next.trigger,p)) return ['','0' + (me.passed+1) + ' · Awaiting server']
  if (!me.passed) return null
  const [span,east,west] = world.gates
  const toward = (x,z) => {
    const facing = Math.atan2(x-p.x,p.z-z) - yaw
    return directions[(Math.round(facing*4/Math.PI)%8+8)%8]
  }
  if (p.y === 0 && p.z < -3) {
    const pad = world.pads.find(pad => pad.name === 'Return' && (pad.x < 0) === (p.x < 0))
    // Drop into the aisle first, clear of the balcony supports. Allow
    // room to brake when changing direction at walking speed.
    if (p.z < pad.z-.6 && Math.abs(p.x)<4) return [toward(p.x,pad.z),'Back to aisle']
    return [toward(pad.x,pad.z),'Return pad']
  }
  if (p.y === span.y) {
    const pad = world.pads.find(pad => pad.name === (me.passed === 1 ? east : west).name)
    return [toward(pad.x,pad.z),pad.name + ' lift']
  }
  if (p.y !== east.y || me.passed !== 2 || p.x < -2) return null
  // The white stripe is at X = 0. At full speed the takeoff window
  // starts just over a metre before the stripe and lasts past it.
  if (p.x <= 1.15 && p.vx < -7.6) return ['Space','Jump now']
  const key = toward(west.x,p.z)
  return ['Shift + ' + key,p.x > 1.15 ? 'Jump in ' + p.x.toFixed(1) + ' m' : 'Run west']
}

function ascent(me, player, next) {
  if (!player.grounded) return [
    player.vy>0 ? 'Rising · ' + player.vy.toFixed(1) + ' m/s' : 'Descending · ' + Math.abs(player.vy).toFixed(1) + ' m/s',
    'Release movement on a pad to follow its arc. The server counts a beacon when your feet land in its outline.']
  if (next && contains(next.trigger,player)) return ['Predicted landing',
    'Your feet are in the outline. Watch for a snapshot that confirms this beacon.']
  if (!me.passed && player.y<3) return ['01 · Launch to the span',
    'Walk straight ahead with W. Let go as the cyan pad launches you. Aim for the lit ring on the bridge.']
  if (me.passed && player.y<3) return ['Back to the span',
    'Take a cyan pad back to the middle deck. Your beacons are safe. Follow the lit number on the map.']
  if (player.y<5) {
    if (!me.passed) return ['01 · Touch the centre', 'Stand inside the lit outline in the middle of the bridge.']
    const east = me.passed===1
    return [east ? '02 · East lift' : '03 · West lift',
      'Take the ' + (east ? 'east' : 'west') + ' pad on this bridge. Strafe ' +
      (east ? 'right (D)' : 'left (A)') + ' facing north. Let go at takeoff.']
  }
  if (me.passed<2) return ['02 · East balcony', 'Step onto the ring on the east balcony. The server confirms your landing.']
  if (player.x < -3.58) return ['03 · West balcony', 'Move to the lit ring at the west end to finish.']
  return ['03 · Clear the gap', 'Run west. Press Space at the twin white lines near X = 0 m. Keep running until you reach the last ring.']
}

function tip(client, opts, view, player) {
  const me = client.latest.runners[client.id], other = client.latest.runners[1-client.id]
  if (opts.inspect) return ['Inspecting the return stream',
    'Drag Replay to place the partner and bot between snapshots. Your camera stays still. F returns to the live server.']
  if (me.drill && opts.solo) return ['Strafe drill',
    'Your runner moves automatically. Press V to compare both views. Press T to take back control.']
  if (me.drill) return ['Your strafe drill is on',
    'The server loops your runner across the lane, even in a background tab. Watch from the other tab. Press T to race again.']
  if (me.finish) return ['Finish · ' + seconds(me.ticks),
    other?.finish && other.finish === me.finish ? 'Both runners crossed on the same server tick. Press R for another run.' :
    'The server recorded your finish at tick ' + me.finish + '. Press R to restart just your run.']
  if (client.world.pads.length) return ascent(me,player,client.world.gates[me.passed])
  if (view.bot.blocked || opts.ghost) return ['Bot vs. recording',
    view.bot.blocked ? 'The bot now visits the arch. The red lane stays open to you. G compares the recorded shortcut.' :
      'Press B to close the shortcut for the bot in both tabs. The violet ghost keeps its original route.']
  if (!opts.predict) return ['Waiting for confirmation',
    'Reverse with A and D. Your view waits for an acknowledgement. P restores prediction without changing the race.']
  if (!opts.smooth) return ['Latest snapshot only',
    'Watch the bot step forward every update. I buffers the stream so its motion can be drawn between updates.']
  if (opts.link.loss || opts.link.jitter) return ['Look for missing dots',
    'Try a 50 ms buffer and watch the hold count. Increase it to 150 ms. Smoother motion costs extra delay.']
  if (opts.split) return ['One race, two views',
    'Compare the raw snapshot with your predicted movement and the smoothed runners. Press F to inspect a pair of updates.']
  if (opts.solo) return ['One tab and a bot',
    'This browser is running a solo room. Move with WASD. Press V to compare views or I to toggle bot smoothing.']
  if (!other) return ['One keyboard, two tabs',
    'Open tab 2 and press T there. Come back to watch its cyan runner. Use WASD to move and drag to look.']
  if (other.drill) return ['Track the cyan runner',
    'Strafe with A and D. Press V to compare raw and smoothed motion. Switch lag with keys 1–5 while moving.']
  if (!me.ticks) return ['Partner connected',
    'Press T here, then switch tabs to watch your runner. Or race with WASD, Shift and Space. Drag to look.']
  return ['Your view · their movement',
    'P predicts your inputs. I smooths the other runners. Try changing the lag here and watching from the other tab.']
}

export function status(message, mode) {
  const live = message === 'Live'
  if (mode !== 'node') {
    set('room-name',mode === 'solo' ? 'Solo worker · one tab' : 'Shared worker · two tabs')
    byId('rejoin').title = 'Reconnect to the browser worker'
    byId('peer').hidden = mode === 'solo'
  }
  document.body.classList.toggle('online',live)
  byId('waiting').hidden = live
  byId('retry').hidden = message === 'Connecting'
  set('status',message)
  set('notice',message)
  if (!live) set('explain',message === 'Room full' ?
    'Both places are in use. Switch to a connected tab or close one. Its place is held for eight seconds. Retrying automatically.' :
    mode === 'node' ? 'Waiting for the local server. Run npm run dev in Strafe Lab. This tab will reconnect automatically.' :
    'Connecting to the arena in this browser. If it stays offline, allow browser workers or try another desktop browser.')
}

export function matchUI() {
  const draw = displays()
  return function present(client, opts, view, player, peer, yaw) {
    const { latest, id, pending, world } = client
    const { gates, pickups } = world
    const axis = world.pads.length ? 'y' : 'x'
    const me = latest.runners[id], other = latest.runners[1-id]
    const { bot } = view
    const smoothing = !!opts.inspect || opts.smooth
    const label = 'P' + (id+1), partner = 'P' + (2-id)
    set('you',label + ' · You')
    set('other',partner + ' · Player')
    set('your-time',result(me,world))
    set('their-time',result(other,world))
    set('your-lag',ms(me.rtt))
    set('their-lag',other ? ms(other.rtt) : '—')
    byId('open').hidden = opts.solo || !!other
    byId('count').hidden = !opts.solo && !other
    set('count',opts.solo ? '1 / 1 + Bot' : '2 / 2 + Bot')
    const next = gates[me.passed]
    set('gate',me.drill ? 'Strafe drill' : !next ? 'Finish' :
      next.name ? '0' + (me.passed+1) + ' · ' + next.name : 'Gate 0' + (me.passed+1))
    if (world.pads.length) {
      set('height','Y ' + player.y.toFixed(2) + ' m')
      if (opts.split) set('received-height','Y ' + me.y.toFixed(2) + ' m')
      const cue = !opts.inspect && routeCue(me,player,yaw,world)
      byId('route-cue').hidden = !cue
      if (cue) {
        byId('route-cue').classList.toggle('jump',cue[0] === 'Space')
        set('route-key',cue[0])
        set('route-action',cue[1])
      }
    }
    set('score',me.drill ? 'T to exit' : seconds(me.ticks))
    set('local-mode',me.drill ? 'Drill' : opts.predict ? 'Predicted' : 'Confirmed')
    set('remote-mode',opts.inspect ? 'Replay' : opts.smooth ? 'Smooth' : 'Raw')
    set('local-name','You')
    set('peer-name',partner)
    set('local-pos',position(player))
    set('peer-pos',position(peer))
    set('bot-pos',position(bot))
    set('ghost-pos',position(view.ghost))
    byId('ghost-row').hidden = !opts.ghost
    byId('readouts').classList.toggle('intro',!me.ticks && !me.drill && !opts.inspect)
    set('input','Input #' + client.seq)
    set('commands-title',me.skipped ? 'Inputs · ' + me.skipped + ' skipped' : 'Your inputs')
    set('ack','Ack #' + me.ack)
    set('wait',client.wait == null ? 'Ack —' : 'Ack in ' + ms(client.wait))
    set('pending',pending.length + ' pending')
    set('gap',me.drill ? 'Server drill' : 'Gap ' + gap(client.predicted,me).toFixed(2) + ' m')
    set('correction','Correction ' + client.correction.toFixed(2) + ' m')
    set('interval',smoothing ? 't' + view.start + ' → t' + view.end : 'Latest t' + latest.tick)
    const held = client.holding && !opts.inspect && smoothing
    set('mix',held ? 'Holding' : smoothing ? Math.round(view.mix * 100) + '% blend' : 'Raw')
    byId('mix').dataset.held = held
    set('holds',client.holds + (client.holds === 1 ? ' hold' : ' holds'))
    set('loss-count',(latest.lost || 0) + ' lost · ' + client.stale + ' stale')
    if (opts.inspect) set('offset',ms((latest.tick-view.tick)*1000/HZ) + ' back')
    set('target','To ' + pickups[bot.target].name)
    set('travel',bot.last ? 'Last ' + seconds(bot.last) : 'Last —')
    set('baseline','Ghost ' + seconds(bot.baseline))
    set('plans',bot.replans + (bot.replans === 1 ? ' replan' : ' replans'))
    set('block-label',bot.blocked ? 'Open shortcut' : 'Close shortcut')
    pressed('block',bot.blocked)
    pressed('drill',me.drill)
    if (!other) opts.trackPeer = false
    byId('track').disabled = !other
    set('track',(opts.trackPeer ? partner : 'Bot') + ' ' + axis.toUpperCase() + (other ? ' ⇄' : ''))
    if (opts.inspect) {
      const tracked = sample => opts.trackPeer ? sample.runners[1-id] : sample.bot
      const start = tracked(client.history.find(f => f.tick === view.start))
      const end = tracked(client.history.find(f => f.tick === view.end))
      set('math',!start || !end || start.generation !== end.generation ? 'No blend across a new spawn' :
        start[axis].toFixed(2) + ' → ' + end[axis].toFixed(2) + ' at ' + Math.round(view.mix*100) +
        '% = ' + tracked(view)[axis].toFixed(2) + ' m')
    }
    draw(player,peer,view,client,yaw,opts,smoothing)
    const [title, body] = tip(client,opts,view,player)
    set('coach-title',title)
    set('coach',body)
  }
}
