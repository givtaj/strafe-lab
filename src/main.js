import { play } from './loop.js'
import { newRun, tick, courseTree } from './simulation.js'
import { gates, gateSolids, solids } from './course.js'
import { buildBsp } from './bsp.js'
import { HZ, AIR_LIMIT, candidates } from './movement.js'
import { renderer } from './render.js'
import { collisionMap } from './map.js'
import { createReceivers } from './gates.js'
import { gateTrace } from './trace.js'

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
  const lesson = new URLSearchParams(location.search).get('triggers')
  if (lesson == null) {
    const menu = byId('shortcuts')
    const dismiss = event => {
      if (menu.open && !menu.contains(event.target)) menu.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('keydown', event => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return
      if (['KeyW','KeyA','KeyS','KeyD','KeyR'].includes(event.code)) {
        // Space opens a focused summary. Once movement begins, the next
        // Space must jump even if the player just dismissed the menu.
        if (menu.contains(event.target)) event.target.blur()
        menu.open = false
      } else if (menu.open && event.code === 'Escape') {
        event.preventDefault()
        menu.querySelector('summary').focus()
        menu.open = false
      }
    })
  }
  const rule = ['round','race'].includes(lesson) ? lesson : 'lap'
  const world = lesson != null ? gateSolids : solids
  const tree = lesson != null ? buildBsp(world) : courseTree
  let draw = renderer(canvas, world)
  const map = byId('bsp')
  const drawMap = collisionMap(map, tree, world)
  const options = { boxes: true, pauseOnEntry: false, stopped: false }
  let run, feed, query, view = { yaw: 0 }

  const actions = {
    KeyH() {
      const panel = byId('telemetry')
      panel.hidden = !panel.hidden
      if (lesson != null && !panel.hidden) map.hidden = true
    },
    KeyB() {
      map.hidden = !map.hidden
      if (lesson != null && !map.hidden) byId('telemetry').hidden = true
      drawMap(run.player, view.yaw, query)
    },
  }
  if (lesson != null) {
    actions.KeyT = () => { options.boxes = !options.boxes; redraw() }
    actions.KeyF = () => { options.pauseOnEntry = !options.pauseOnEntry; redraw() }
    actions.KeyL = () => { feed.hold(!feed.held, run.clock); redraw() }
    actions.KeyN = () => stepOnce()
  }
  const trace = lesson != null ? gateTrace(rule, actions) : null

  function updatePrompt(paused, mode) {
    const finished = feed.hud.passed === gates.length
    const prompt = byId('prompt')
    if (trace) {
      byId('step-once').hidden = !paused || !run.clock
      byId('message-data').hidden = !paused || !feed.history.length
    }
    prompt.hidden = !paused && !finished && (run.clock > 0 || mode === 'locked')
    if (prompt.hidden) return
    if (finished) {
      set('action', (rule === 'round' ? 'Objective  /  ' : 'Finish  /  ') + displayTime(run.ticks))
      set('hint', 'All gates cleared · R to run again')
    } else if (paused) {
      set('action', options.stopped ? 'Entry paused' : 'Paused')
      set('hint', trace ? 'Move to resume' : 'Click or press a movement key to resume')
    } else {
      set('action', mode === 'drag' ? 'Drag to look' : 'Click to lock mouse')
      set('hint', trace ? 'WASD to walk · Shift to run' :
        mode === 'drag' ? 'Move to start · Follow the lit gates' : 'Or drag to look · Clear all three gates')
    }
  }

  function hud(elapsed) {
    const { player: p, ticks } = run
    const { passed } = feed.hud
    const speed = Math.hypot(p.vx, p.vz)
    set('speed', speed.toFixed(2))
    set('state', p.grounded ? 'Grounded' : p.vy > 0 ? 'Rising' : 'Falling')
    byId('bar').style.transform = 'scaleX(' + speed / AIR_LIMIT + ')'
    const timer = byId('timer')
    const countdown = rule === 'round' && passed < gates.length
    const remaining = (run.phase === 'freeze' ? run.enabledAt : run.deadline) - Math.max(1,run.clock)
    const time = displayTime(countdown ? remaining : rule === 'race' ? run.clock : ticks)
    if (rule === 'round') set('clock-label', countdown ? run.phase === 'freeze' ? 'Freeze left' : 'Round left' : 'Clear time')
    timer.firstChild.nodeValue = time.split('.')[0]
    timer.lastChild.textContent = time.slice(-4)
    for (const [i, node] of [...byId('progress').children].entries()) {
      node.classList.toggle('done', i < passed)
    }

    const gate = gates[passed]
    set('goal', gate ? 'Gate ' + two(passed+1) : 'Complete')
    set('distance', gate ? Math.hypot(gate.x-p.x, gate.z-p.z).toFixed(1)+' m' : '3 / 3')
    const bearing = gate ? Math.atan2(gate.x-p.x, p.z-gate.z) - view.yaw : 0
    byId('arrow').setAttribute('transform', 'rotate(' + bearing*180/Math.PI + ' 20 20)')
    set('pos', vector(p.x, p.y, p.z))
    set('vel', vector(p.vx, p.vy, p.vz))
    set('frame', elapsed ? (elapsed*1000).toFixed(1)+' ms' : 'Idle')
    set('tick', run.clock + '  /  ' + HZ + ' Hz')
    drawMap(p, view.yaw, query)
  }

  const { redraw, stepOnce } = play(canvas, {
    actions, walk: !!trace,
    eliminateButton: rule === 'lap' ? null : byId('eliminate'),
    reset() {
      run = newRun(rule)
      feed = createReceivers()
      options.stopped = false
      query = candidates(run.player, tree)
      return run.player
    },
    step(cmd) {
      query = tick(run, cmd, tree) ?? (run.warped ? candidates(run.player, tree) : query)
      options.stopped = false
      for (const message of run.outbox) {
        feed.receive(message)
        if (options.pauseOnEntry && message.type === 'gate.enter') options.stopped = true
      }
      if (options.stopped) return 'pause'
      if (run.warped) return 'respawn'
    },
    running: () => run.clock && run.passed < gates.length,
    prompt: updatePrompt,
    draw(eye, orientation, elapsed) {
      view = orientation
      draw(eye, view, feed.lights.passed, run.passed, !!trace && options.boxes)
      hud(elapsed)
      trace?.(run, feed, view.yaw, options)
    },
    restore() { draw = renderer(canvas, world) },
  })
}

try {
  start()
} catch (error) {
  byId('error').hidden = false
  set('error', error.message)
  console.error(error)
}
