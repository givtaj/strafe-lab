import { bindControls } from './input.js'
import { newRun, tick, advance } from './simulation.js'
import { gates } from './course.js'
import { HZ, AIR_LIMIT } from './movement.js'
import { renderer } from './render.js'

const byId = name => document.getElementById(name)
const canvas = byId('world')
const set = (id, value) => {
  const node = byId(id)
  if (node.textContent !== value) node.textContent = value
}
const two = n => String(n).padStart(2, '0')
const vector = (...values) => values.map(v => v.toFixed(2).padStart(6)).join(' ')

function displayTime(ticks) {
  const ms = Math.round(ticks * 1000 / HZ)
  return two(Math.floor(ms / 60000)) + ':' + two(Math.floor(ms / 1000) % 60) +
    '.' + String(ms % 1000).padStart(3, '0')
}

function start() {
  let draw = renderer(canvas)
  let run = newRun()
  let mode = 'free', paused = false
  let frameId = 0, last = null, remainder = 0, simTicks = 0
  let previous = { ...run.player }

  function wake() {
    paused = false
    if (!frameId) frameId = requestAnimationFrame(frame)
  }

  function pause() {
    paused = true
    cancelAnimationFrame(frameId)
    frameId = 0
    last = null
    updatePrompt()
  }

  function restart() {
    run = newRun()
    previous = { ...run.player }
    remainder = 0
    simTicks = 0
    last = null
    wake()
  }

  const input = bindControls(canvas, {
    wake, pause, restart,
    mode(value) { mode = value; updatePrompt() },
    toggleHud() { byId('telemetry').hidden = !byId('telemetry').hidden },
  })

  function updatePrompt() {
    const finished = run.passed === gates.length
    const prompt = byId('prompt')
    prompt.hidden = !paused && !finished && (run.ticks > 0 || mode === 'locked')
    if (prompt.hidden) return
    if (finished) {
      set('action', 'Finish  /  ' + displayTime(run.ticks))
      set('hint', 'All gates cleared · R to run again')
    } else if (paused) {
      set('action', 'Paused')
      set('hint', 'Click or press a movement key to resume')
    } else {
      set('action', mode === 'drag' ? 'Drag to look' : 'Click to lock mouse')
      set('hint', mode === 'drag' ? 'Move to start · Follow the lit gates' : 'Or drag to look · Clear all three gates')
    }
  }

  function hud(elapsed) {
    const { player: p, ticks, passed } = run
    const speed = Math.hypot(p.vx, p.vz)
    set('speed', speed.toFixed(2))
    set('state', p.grounded ? 'Grounded' : p.vy > 0 ? 'Rising' : 'Falling')
    byId('bar').style.transform = 'scaleX(' + speed / AIR_LIMIT + ')'
    const timer = byId('timer')
    const time = displayTime(ticks)
    timer.firstChild.nodeValue = time.split('.')[0]
    timer.lastChild.textContent = time.slice(-4)
    for (const [i, node] of [...byId('progress').children].entries()) {
      node.classList.toggle('done', i < passed)
    }

    const gate = gates[passed]
    set('goal', gate ? 'Gate ' + two(passed+1) : 'Complete')
    set('distance', gate ? Math.hypot(gate.x-p.x, gate.z-p.z).toFixed(1)+' m' : '3 / 3')
    const bearing = gate ? Math.atan2(gate.x-p.x, p.z-gate.z) - input.view.yaw : 0
    byId('arrow').setAttribute('transform', 'rotate(' + bearing*180/Math.PI + ' 20 20)')
    updatePrompt()
    set('pos', vector(p.x, p.y, p.z))
    set('vel', vector(p.vx, p.vy, p.vz))
    set('frame', elapsed ? (elapsed*1000).toFixed(1)+' ms' : 'Idle')
    set('tick', simTicks + '  /  ' + HZ + ' Hz')
  }

  function frame(now) {
    frameId = 0
    const elapsed = last == null ? 0 : (now - last) / 1000
    last = now
    remainder = advance(remainder, elapsed, () => {
      Object.assign(previous, run.player)
      tick(run, input.sample())
      if (run.ticks) simTicks++
    })

    const p = run.player
    const running = run.ticks && run.passed < gates.length
    const active = running || input.active() || p.vx || p.vz || !p.grounded
    // Interpolate positions only. The camera responds directly to mouse motion.
    const blend = active ? remainder * HZ : 1
    const eye = {}
    for (const axis of ['x','y','z']) eye[axis] = previous[axis] + (p[axis] - previous[axis]) * blend
    draw(eye, input.view, run.passed)
    hud(elapsed)
    if (active) wake()
    else last = null
  }

  window.addEventListener('resize', () => {
    if (paused) draw(run.player, input.view, run.passed)
    else wake()
  })
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); pause() })
  canvas.addEventListener('webglcontextrestored', () => {
    draw = renderer(canvas)
    draw(run.player, input.view, run.passed)
  })
  wake()
}

try {
  start()
} catch (error) {
  byId('error').hidden = false
  set('error', error.message)
  console.error(error)
}
