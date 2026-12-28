import { bindControls } from './input.js'
import { HZ } from './movement.js'
import { advance } from './simulation.js'

// A restored WebGL context has no meshes or programs. Leave the controls
// released until reconstruction succeeds, including during delayed capture.
export function watchGraphics(canvas, input, rebuild, restored) {
  const alert = canvas.ownerDocument.getElementById('error')
  const graphics = { ready: true }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    graphics.ready = false
    input.stop()
    alert.textContent = 'Graphics paused. Controls released while the view recovers.'
    alert.hidden = false
  })
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      rebuild()
      graphics.ready = true
      alert.hidden = true
      alert.textContent = ''
      restored()
    } catch {
      graphics.ready = false
      alert.textContent = 'Could not restore the view. Reload the page to try again.'
      alert.hidden = false
    }
  })
  return graphics
}

// Shared browser clock. Each level owns its simulation and presentation.
// A redraw while paused uses the last rendered position, even on a threshold.
export function play(canvas, level) {
  let player = level.reset()
  let previous = { ...player }, eye = { ...player }
  let frameId = 0, last = null, remainder = 0
  let paused = false, mode = 'free'

  function wake() {
    if (!graphics.ready) return
    paused = false
    if (!frameId) frameId = requestAnimationFrame(frame)
  }

  function pause() {
    paused = true
    cancelAnimationFrame(frameId)
    frameId = 0
    last = null
    level.prompt(paused, mode)
  }

  function restart() {
    player = level.reset()
    previous = { ...player }
    eye = { ...player }
    remainder = 0
    last = null
    wake()
  }

  const input = bindControls(canvas, {
    enabled: () => graphics.ready,
    wake, pause, restart, walk: level.walk, eliminateButton: level.eliminateButton, actions: level.actions,
    mode(value) { mode = value; level.prompt(paused, mode) },
  })

  function redraw(elapsed = 0) {
    if (!graphics.ready) return
    level.draw(eye, input.view, elapsed)
    level.prompt(paused, mode)
  }

  // Pausing cleared held controls. One press advances just the simulation
  // and its message handlers, without restarting the browser clock.
  function stepOnce() {
    if (!paused || !graphics.ready) return
    level.step(input.sample())
    Object.assign(previous, player)
    Object.assign(eye, player)
    remainder = 0
    redraw()
  }

  function frame(now) {
    frameId = 0
    const elapsed = last == null ? 0 : (now - last) / 1000
    last = now
    remainder = advance(remainder, elapsed, () => {
      Object.assign(previous, player)
      const effect = level.step(input.sample())
      // Never interpolate across a respawn or stop short of an inspected entry.
      if (effect === 'respawn' || effect === 'pause') Object.assign(previous, player)
      if (effect === 'pause') {
        input.stop()
        return false
      }
    })

    const active = level.running?.() || input.active() || player.vx || player.vz || !player.grounded
    const blend = active ? remainder * HZ : 1
    for (const axis of ['x','y','z']) eye[axis] = previous[axis] + (player[axis] - previous[axis]) * blend
    redraw(elapsed)
    if (active && !paused) wake()
    else last = null
  }

  window.addEventListener('resize', () => {
    if (paused) redraw()
    else wake()
  })
  const graphics = watchGraphics(canvas, input, () => level.restore(), redraw)
  wake()
  return { redraw, stepOnce }
}
