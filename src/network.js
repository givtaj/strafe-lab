import { play } from './loop.js'
import { gateSolids, gates } from './course.js'
import { HZ } from './movement.js'
import { renderer, stackedViews } from './render.js'
import { createSession, stepSession, distance, MAX_RTT, RTT_STEP, INTERVAL, SNAPSHOT_HZ } from './prediction.js'
import { instruments } from './scope.js'

const byId = id => document.getElementById(id)
function set(id, text) {
  const node = byId(id)
  if (node.textContent !== text) node.textContent = text
}
const pressed = (id,on) => byId(id).setAttribute('aria-pressed', String(on))
const ms = ticks => Math.round(ticks*1000/HZ) + ' ms'
const metres = distance => distance.toFixed(2) + ' m'
const vector = p => [p.x,p.y,p.z].map(v => v.toFixed(2).padStart(6)).join(' ')

function readouts(s, peak, preview) {
  const { time, confirmed: packet, server } = s
  const predicted = preview?.player ?? s.predicted
  const entries = packet.entries.length
  const finish = entries === gates.length
  byId('readouts').classList.toggle('intro', time === 0)
  set('gate', finish ? 'Finish' : 'Gate 0' + (entries + 1))
  set('score', entries + ' / ' + gates.length + ' confirmed')
  set('position-name', preview ? 'Replay' : 'Predicted')
  set('predicted-label', preview ? 'Replay' : 'Predicted')
  set('predicted-rate', preview ? '#' + (preview.input?.id ?? packet.ack) : HZ + ' Hz')
  set('gap-name', preview ? 'Replay gap' : 'Prediction gap')
  set('predicted-pos', vector(predicted))
  set('server-pos', vector(server.run.player))
  set('snapshot-pos', vector(packet.player))
  set('gap', metres(distance(predicted, packet.player)))

  set('clock', 'Tick ' + time)
  set('command', 'Input #' + time)
  set('processed', 'Applied #' + server.ack)
  set('sent', 'Sent #' + Math.floor(time/INTERVAL) + ' · ' + SNAPSHOT_HZ + ' Hz')
  set('ack', 'Ack #' + packet.ack)
  set('received', s.received + ' accepted')
  set('lost', s.dropped + ' lost · ' + s.stale + ' stale')
  set('snapshot', packet.id ? 'Snapshot #' + packet.id : 'Spawn state')
  set('journey', 't' + packet.tick + ' → t' + s.arrival)
  set('replay', s.replayed + ' replayed')
  set('pending', s.pending.length + ' pending')
  byId('replay').title = s.replayed ? 'Replayed inputs #' + (packet.ack+1) + ' through #' + s.arrival :
    'The last accepted update needed no replay.'
  set('age', ms(time - packet.tick))
  set('correction', metres(s.correction))
  set('peak', 'Peak ' + metres(peak))
}

function describeInput(input) {
  if (!input) return 'Restore'
  const move = [input.forward > 0 ? 'W' : input.forward < 0 ? 'S' : '',
    input.right > 0 ? 'D' : input.right < 0 ? 'A' : '', input.jump ? 'Jump' : '']
  const keys = move.filter(Boolean).join(' + ') || 'Coast'
  return Math.hypot(input.forward,input.right) > .5 ? 'Shift + ' + keys : keys
}

function explain(s, camera, freeze, last, link, preview) {
  const { time, confirmed } = s
  if (preview) {
    const n = preview.input ? preview.input.id - confirmed.ack : 0
    const detail = preview.input ? 'Applied input #' + preview.input.id + ' (' + describeInput(preview.input) + ').' :
      'Restored snapshot #' + confirmed.id + ' before applying any pending inputs.'
    return ['Replay · ' + n + ' of ' + s.replayed, detail + ' The server and clock stay frozen. Press N to leave the replay and step.']
  }
  if (s.pushQueued) return ['Server push armed', time ? 'Advance time. The server gets a sideways impulse that your prediction cannot anticipate.' :
    'Move to start. The server will push you sideways on the first input. Watch the correction graph.']
  if (freeze) return ['Freezing in ' + ms(freeze-time), time ?
    'At the pause, compare the tick of the snapshot with the tick when it arrived.' :
    'Hold Shift + W to sprint. After 48 ticks, compare the three positions.']
  if (last.push && time - last.push.tick < 3*HZ) {
    const { tick, delta, replay, id } = last.push
    return ['Corrected by ' + metres(delta) + ' · t' + tick,
      'Snapshot #' + id + ' included the push. After replaying ' + replay + ' inputs, the prediction ' +
      (delta ? 'shifted. Later updates can agree again.' : 'stayed in place. Try pushing away from a wall.')]
  }
  if (last.gate && time-last.gate.at < 2*HZ) {
    return [last.gate.id + ' confirmed', 'The server scored input #' + last.gate.command + ' at tick ' + last.gate.tick +
      '. The client learned at tick ' + last.gate.at + '. Replaying inputs never scores twice.']
  }
  if (confirmed.entries.length === gates.length) return ['Finish confirmed once',
    'Only the server scores. Press R to retry with the current lag settings.']
  if (last.frozen) return ['48 ticks later · 400 ms', 'Snapshot #' + confirmed.id + ' acknowledges input #' + confirmed.ack +
    '. ' + (s.replayed ? 'Drag the replay slider left to rewind, then right to rebuild the prediction.' :
      'No pending inputs to replay. Try increasing the round trip.')]
  if (!time) return [camera === 'confirmed' ? 'Try a strafe' : 'Same inputs, two views',
    'Move with WASD. Hold Shift to run. Press P mid-strafe or V to compare. Click or drag to look.']
  if (link.jitter || link.loss) return ['Watch the return path',
    'Jitter varies snapshot timing. Loss skips updates. The client can still replay every input from a fresh snapshot.']
  if (camera === 'confirmed') return ['Waiting for snapshots',
    'Movement updates only on arrival. Look stays local. Press P mid-run to feel immediate movement.']
  if (distance(s.predicted, confirmed.player) < .01) return ['Positions aligned',
    'Try X for a push only the server knows about. Watch the snapshot correct the predicted position.']
  return ['Distance vs. error',
    'The gap is how far apart the two views are. Correction measures how far a fresh snapshot changed the prediction.']
}

function start() {
  const canvas = byId('world')
  const scope = instruments()
  let render = renderer(canvas, gateSolids)
  const link = { rtt: 200, jitter: false, loss: false }
  const slider = byId('rtt')
  const presets = [...byId('presets').children]
  let session, last, preview, freeze = 0, camera = 'confirmed', single = 'confirmed'

  function showCamera(next) {
    camera = next
    if (next !== 'split') single = next
    for (const id of ['confirmed','predicted','split']) pressed(id, camera === id)
    byId('received-view').hidden = camera === 'predicted'
    byId('predicted-view').hidden = camera === 'confirmed'
    byId('panes').classList.toggle('split', camera === 'split')
  }

  function settings(value) {
    link.rtt = Math.max(0, Math.min(MAX_RTT, value))
    slider.value = link.rtt
    set('delay', link.rtt + ' ms')
    set('one-way', link.rtt/2 + ' ms each way')
    for (const button of presets) button.setAttribute('aria-pressed', String(Number(button.textContent) === link.rtt))
    pressed('jitter', link.jitter)
    pressed('loss', link.loss)
  }

  const actions = {
    KeyP() { showCamera(camera === 'predicted' ? 'confirmed' : 'predicted'); redraw() },
    KeyV() { showCamera(camera === 'split' ? single : 'split'); redraw() },
    KeyJ() { link.jitter = !link.jitter; settings(link.rtt); redraw() },
    KeyL() { link.loss = !link.loss; settings(link.rtt); redraw() },
    BracketLeft() { settings(link.rtt-RTT_STEP) },
    BracketRight() { settings(link.rtt+RTT_STEP) },
    KeyX() { session.pushQueued = true; redraw() },
    KeyF() { freeze = freeze ? 0 : session.time + .4*HZ; redraw() },
    KeyN() { if (session.time) stepOnce() },
    KeyH() { document.body.classList.toggle('clean'); redraw() },
  }

  function onClick(button, handler) {
    button.addEventListener('mousedown', e => e.preventDefault())
    button.addEventListener('click', handler)
  }
  for (const id of ['confirmed','predicted','split']) {
    onClick(byId(id), () => { showCamera(id); redraw() })
  }
  for (const [id, key] of [['jitter','KeyJ'],['loss','KeyL'],['push','KeyX'],['freeze','KeyF'],['step','KeyN']]) {
    onClick(byId(id), actions[key])
  }
  slider.addEventListener('input', () => settings(slider.valueAsNumber))
  slider.addEventListener('pointerup', () => slider.blur())
  for (const [i, button] of presets.entries()) {
    const select = () => settings(Number(button.textContent))
    button.title = (i+1) + ' · ' + button.textContent + ' ms round trip'
    actions['Digit' + (i+1)] = select
    onClick(button, select)
  }
  settings(link.rtt)

  const scrub = byId('scrub')
  function inspect(id) {
    preview = session.replay[id-session.confirmed.ack]
    if (camera === 'confirmed') showCamera('split')
    redraw()
  }
  scrub.addEventListener('input', () => inspect(scrub.valueAsNumber))
  onClick(byId('rewind'), () => inspect(session.confirmed.ack))
  onClick(byId('latest'), () => inspect(session.arrival))

  const { redraw, stepOnce } = play(canvas, {
    actions, walk: true,
    reset() {
      session = createSession()
      last = {}
      preview = null
      freeze = 0
      scope.reset()
      return session.predicted
    },
    step(cmd) {
      preview = null
      stepSession(session, cmd, link)
      if (!session.time) return
      scope.sample(session)
      const { time, correction, accepted, replayed, confirmedEntries } = session
      if (accepted && session.confirmed.pushes > (last.push?.count ?? 0)) {
        last.push = { tick: time, delta: correction, replay: replayed,
          id: session.confirmed.id, count: session.confirmed.pushes }
      }
      if (confirmedEntries.length) last.gate = { ...confirmedEntries.at(-1), at: time }
      last.frozen = freeze === time
      if (last.frozen) {
        freeze = 0
        return 'pause'
      }
    },
    running: () => session.time > 0,
    prompt(paused) {
      byId('pause').hidden = !paused
      byId('step').hidden = !session.time
      const review = paused && session.replayed > 0
      byId('review').hidden = !review
      document.body.classList.toggle('reviewing', review)
      if (review) {
        const from = session.confirmed.ack, to = session.arrival
        scrub.min = from
        scrub.max = to
        scrub.value = preview ? preview.input?.id ?? from : to
        set('rewind', '#' + from)
        set('latest', '#' + to)
        set('step-input', preview ? describeInput(preview.input) : 'Drag to rewind')
        scrub.setAttribute('aria-valuetext', 'Input ' + scrub.value + ' of ' + to)
      }
      set('reason', last.frozen ? 'Frozen · t' + session.time : 'Paused')
    },
    draw(eye, view) {
      const confirmed = session.confirmed
      const passed = confirmed.entries.length
      const predicted = preview?.player ?? eye
      render(camera === 'predicted' ? predicted : confirmed.player, view, passed, passed, false,
        camera === 'split' ? predicted : null)
      byId('panes').classList.toggle('stacked', stackedViews(canvas))
      if (document.body.classList.contains('clean')) return
      readouts(session, scope.draw(session, view.yaw, preview), preview)
      pressed('freeze', !!freeze)
      byId('push').disabled = session.pushQueued
      const [title, body] = explain(session, camera, freeze, last, link, preview)
      set('coach-title', title)
      set('coach', body)
    },
    restore() { render = renderer(canvas, gateSolids) },
  })
}

try {
  start()
} catch (error) {
  byId('error').hidden = false
  set('error', error.message)
  console.error(error)
}
