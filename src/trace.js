import { gates, gateSolids, gateRoute } from './course.js'
import { HZ } from './movement.js'

const byId = id => document.getElementById(id)
function set(node, value) {
  if (node.textContent !== value) node.textContent = value
}
const seconds = ticks => (ticks/HZ).toFixed(2) + ' s'
const number = i => String(i + 1).padStart(2, '0')

// Same axes as the collision map. The band is the real detector footprint,
// the dot is the sampled centre of the feet, and forward at spawn points right.
function gatePlan() {
  const svg = byId('gate-plan')
  function shape(group, tag, attrs) {
    const node = document.createElementNS(svg.namespaceURI, tag)
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v)
    byId(group).append(node)
    return node
  }
  function box(group, {min, max}) {
    return shape(group, 'rect', { x: -max[2], y: min[0], width: max[2]-min[2], height: max[0]-min[0] })
  }
  for (const solid of gateSolids) {
    if (solid.material === 'deck' || solid.min[1] > 0) continue
    box('walls', solid)
  }
  shape('sensors', 'polyline', { points: gateRoute.map(([x,z]) => [-z,x]).join(' ') })
  const markers = gates.map(({ x, z, trigger }, i) => {
    const band = box('sensors', trigger)
    const label = shape('sensors', 'text', {x: -z, y: x + 5.2})
    label.textContent = number(i)
    return { band, label }
  })
  return (run, yaw) => {
    const p = run.player
    byId('feet').setAttribute('transform', `translate(${-p.z} ${p.x}) rotate(${yaw*180/Math.PI})`)
    for (const [i, { band, label }] of markers.entries()) {
      const state = i === run.passed ? 'armed' : i < run.passed ? 'spent' : 'waiting'
      band.setAttribute('class', state)
      label.setAttribute('class', state)
    }
  }
}

function describe(run, feed, stopped, boxes, ignored) {
  const { phase, enabledAt, clock, mode, inside, dwell, deadline } = run
  const { hud, queued, held, history } = feed
  if (phase !== 'live') {
    const name = phase === 'freeze' ? 'Round freeze' : 'Eliminated'
    return [name + ' · ' + seconds(enabledAt-clock), 'Hold W. Watch for move.enabled on the first tick that accepts movement.']
  }
  if (ignored) {
    const next = gates[run.passed]
    return [ignored.id + ' · ' + ignored.reason, next ?
      'The sensor detected your feet. Only ' + next.id + ' is armed, so the entry count stays at ' + hud.score + '.' :
      'The sensor detected your feet. All three gates have already scored. Press R to reset.']
  }
  if (queued) return [queued + ' held for lights', 'The HUD updated first. Press L to deliver the queue without crossing again.']
  if (hud.passed === gates.length) return [mode === 'round' ? 'Objective complete' : 'Three messages delivered',
    'Re-enter a gate. The sensor still sees your feet, but each gate scores just once. Press R to reset.']
  if (stopped) return ['Paused on entry · tick ' + clock, 'Press N to advance one tick. Watch time inside increase while the message count stays fixed.']
  if (inside) return [dwell === 1 ? 'Contact detected' : 'Still inside · ' + dwell + ' ticks',
    'The sensor checks your feet every tick. Only entering the armed gate sends a message.']
  if (held) return ['Light delivery held', 'Cross the next gate. The HUD will advance while the old gate stays lit.']
  const recent = history[0]
  if (recent?.type === 'move.enabled' && recent.wait != null && clock - recent.tick < 4*HZ) {
    return ['Movement enabled · tick ' + recent.tick, 'You could move after ' + recent.wait + ' ticks (' + seconds(recent.wait) + '). Try the other rule from the same start.']
  }
  if (mode === 'round') return ['Team objective · ' + seconds(deadline - Math.max(1,clock)),
    'Hold Shift to run all three gates in 12 seconds. Press K to go out until the next round’s freeze ends.']
  if (mode === 'race') return ['Pickup race · ' + hud.score + ' collected',
    'Collect the gates in order and loop back for more. Press K to go out for two seconds. You keep your pickups.']
  if (!hud.passed) return ['Find the trigger', 'Walk through the ' + (boxes ? 'amber box' : 'lit gate') + '. Press F to pause on entry or L to hold messages for the lights.']
  if (hud.passed === 1) return ['One entry, two receivers', 'The HUD and lights received the same message. Follow the dashed line left toward gate 02.']
  return ['Two gates cleared', 'Follow the arrows to the right, then walk through gate 03. The next message stops the clock.']
}

function payload(message) {
  if (message.type === 'gate.enter') {
    const position = [message.x,message.y,message.z].map(n => n.toFixed(2)).join('  ')
    return `Last · ${message.type} · t${message.tick}\n${message.id} → ${message.next ?? 'finish'} · score ${message.score}\nFeet  ${position} m`
  }
  const detail = message.enabledAt ? 'Movement at tick ' + message.enabledAt :
    message.wait != null ? 'Waited ' + message.wait + ' ticks' : 'New round'
  return message.type + ' · t' + message.tick + '\n' + detail
}

function showHistory(feed) {
  const list = byId('messages')
  list.replaceChildren()
  set(byId('message-data'), feed.history.length ? payload(feed.history[0]) : '')
  for (const message of feed.history) {
    const row = document.createElement('li')
    const detail = message.id ?? (message.wait != null ? seconds(message.wait) :
      message.enabledAt ? '→ ' + message.enabledAt : 'Ready')
    for (const text of ['t' + message.tick, message.type, detail]) {
      const span = document.createElement('span')
      span.textContent = text
      row.append(span)
    }
    list.append(row)
  }
  if (!list.childElementCount) {
    const row = document.createElement('li')
    row.textContent = 'Waiting for first message'
    row.className = 'empty'
    list.append(row)
  }
}

function receiver(id, state, queued = 0) {
  const reader = byId(id)
  reader.classList.toggle('delayed', queued > 0)
  set(reader.querySelector('strong'), state.passed >= gates.length ? 'Complete' : 'Gate ' + number(state.passed))
  const timing = state.deliveredAt > state.tick ? 't' + state.tick + ' → t' + state.deliveredAt : 'Tick ' + state.tick
  set(reader.querySelector('span'), queued ? queued + ' queued' : state.tick == null ? 'Ready' : timing)
  if (reader.dataset.tick !== String(state.tick)) {
    reader.dataset.tick = state.tick
    if (state.tick != null) reader.animate([{ background: '#268679' }, { background: '#18323b' }], 550)
  }
}

export function gateTrace(mode, actions) {
  const plan = gatePlan()
  let latest
  document.title = 'Gate triggers · Strafe Lab'
  document.body.classList.add('gate-lab')
  byId('telemetry').hidden = true
  byId('eliminate').hidden = mode === 'lap'
  if (mode !== 'lap') {
    const link = byId('gate-source')
    link.href = 'learn.html#rounds'
    link.textContent = 'Compare match rules ↗'
  }
  byId('trace').querySelector('[data-mode="' + mode + '"]').setAttribute('aria-current', 'page')
  for (const [id,key] of [['volumes','KeyT'], ['breakpoint','KeyF'], ['hold','KeyL'], ['step-once','KeyN']]) {
    const button = byId(id)
    button.addEventListener('mousedown', e => e.preventDefault())
    button.addEventListener('click', actions[key])
  }

  return function update(run, feed, yaw, options) {
    const { inside, player, clock, dwell } = run
    const { hud, lights, history, queued } = feed
    plan(run, yaw)
    set(byId('trace-clock'), 'Tick ' + clock)
    const active = gates[run.passed]
    const contact = byId('contact')
    contact.classList.toggle('inside', !!inside)
    set(contact, inside ? inside + ' · inside' : active ? active.id + ' · armed' : 'All spent')
    let value = 'Outside'
    if (inside) value = dwell + (dwell === 1 ? ' tick' : ' ticks')
    else if (active) {
      const { min, max } = active.trigger
      const dx = Math.max(0, min[0] - player.x, player.x - max[0])
      const dz = Math.max(0, min[2] - player.z, player.z - max[2])
      value = Math.hypot(dx,dz).toFixed(2) + ' m away'
    }
    set(byId('occupancy'), value)
    set(byId('entry-count'), hud.score + (hud.score === 1 ? ' entry' : ' entries'))
    if (latest !== history[0] || !byId('messages').childElementCount) {
      latest = history[0]
      showHistory(feed)
    }
    receiver('hud-reader', hud)
    receiver('light-reader', lights, queued)
    byId('branches').classList.toggle('held', feed.held)
    const flash = byId('entry-flash')
    const ignored = run.phase === 'live' && run.ignored &&
      (run.ignored.id === inside || clock - run.ignored.tick < HZ*1.5) ? run.ignored : null
    const recent = latest?.type === 'gate.enter' && clock - latest.tick < HZ*1.5
    flash.hidden = !ignored && !recent
    flash.classList.toggle('ignored', !!ignored)
    if (ignored) set(flash, ignored.id + ' · no message · t' + ignored.tick)
    else if (recent) set(flash, latest.id + '  →  gate.enter  ·  t' + latest.tick)
    for (const [id, on] of [['volumes',options.boxes], ['breakpoint',options.pauseOnEntry], ['hold',feed.held]]) {
      const button = byId(id)
      button.setAttribute('aria-pressed', String(on))
      set(button.querySelector('b'), on ? 'On' : 'Off')
    }
    byId('eliminate').disabled = run.phase !== 'live' || hud.passed === gates.length
    const [title, body] = describe(run, feed, options.stopped, options.boxes, ignored)
    set(byId('lesson-title'), title)
    set(byId('lesson-text'), body)
  }
}
