import { DT } from './movement.js'

const controls = new Set(['KeyW','KeyA','KeyS','KeyD','Space','KeyR',
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Escape'])

export function bindControls(canvas, {
  wake, pause, restart, actions = {}, walk = false, fire = false, eliminateButton, mode, enabled = () => true,
}) {
  const doc = canvas.ownerDocument
  const win = doc.defaultView
  const keys = new Set()
  let jump = false, shot = false, eliminate = false, drag = null
  const view = { yaw: 0, pitch: -.075 }
  const locked = () => doc.pointerLockElement === canvas
  const ready = () => !doc.hidden && enabled()
  const held = code => Number(keys.has(code))
  function clear() {
    keys.clear()
    jump = shot = false
    eliminate = false
    drag = null
  }
  function suspend() {
    clear()
    pause()
  }
  function turn(dx, dy) {
    view.yaw += dx
    view.pitch = Math.max(-1.48, Math.min(1.48, view.pitch - dy))
  }

  win.addEventListener('keydown', e => {
    // macOS can consume the release of a key held during a Command shortcut.
    // Drop the old controls and leave the shortcut to the browser.
    if (e.key === 'Meta' || e.metaKey) return clear()
    const sprint = walk && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')
    const action = Object.hasOwn(actions, e.code) && actions[e.code]
    const shoot = fire && e.code === 'KeyF'
    if (!controls.has(e.code) && !action && !sprint && !shoot && !(eliminateButton && e.code === 'KeyK')) return
    if (e.code === 'KeyR' && !restart && !action) return
    if (!ready() || e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented) return
    if (!locked()) {
      const { tagName, type, isContentEditable } = e.target
      if (isContentEditable || tagName === 'SELECT' || tagName === 'TEXTAREA') return
      if (tagName === 'INPUT' && type !== 'range') return
      if (e.code === 'Space' && (tagName === 'BUTTON' || tagName === 'SUMMARY')) return
      if (type === 'range' && e.code.startsWith('Arrow')) return
    }
    e.preventDefault()
    if (e.repeat || keys.has(e.code)) return
    if (e.code === 'Escape') {
      if (locked()) doc.exitPointerLock()
      else suspend()
      return
    }
    if (action) return action()
    if (e.code === 'KeyR') {
      clear()
      view.yaw = 0
      view.pitch = -.075
      restart()
      return
    }
    keys.add(e.code)
    if (e.code === 'Space') jump = true
    if (shoot) shot = true
    if (e.code === 'KeyK') eliminate = true
    wake()
  })
  win.addEventListener('keyup', e => keys.delete(e.code))
  eliminateButton?.addEventListener('mousedown', e => e.preventDefault())
  eliminateButton?.addEventListener('click', () => {
    if (!ready()) return
    eliminate = true
    wake()
  })
  win.addEventListener('blur', suspend)
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) suspend() })
  doc.addEventListener('pointerlockchange', () => {
    drag = null
    if (locked() && !ready()) return stop()
    if (locked()) wake()
    else suspend()
    mode(locked() ? 'locked' : 'free')
  })
  const fallback = () => mode('drag')
  doc.addEventListener('pointerlockerror', fallback)

  // A click requests capture. A deliberate drag works even without that permission.
  canvas.addEventListener('mousedown', e => {
    if (e.button !== 0 || !ready()) return
    if (locked()) {
      if (fire) {
        keys.add('Mouse0')
        shot = true
        wake()
      }
      return
    }
    drag = { x: e.clientX, y: e.clientY, moved: false }
    wake()
  })
  doc.addEventListener('mousemove', e => {
    if (!ready()) return
    if (locked()) {
      turn(e.movementX * .0022, e.movementY * .0022)
    } else if (drag && (e.buttons & 1)) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (!drag.moved && Math.abs(dx)+Math.abs(dy) < 3) return
      turn(dx * .005, dy * .005)
      drag = { x: e.clientX, y: e.clientY, moved: true }
      mode('drag')
    } else return
    wake()
  })
  doc.addEventListener('mouseup', e => {
    if (e.button !== 0) return
    keys.delete('Mouse0')
    if (!drag) return
    const capture = !drag.moved
    drag = null
    if (!capture || !ready()) return
    if (!canvas.requestPointerLock) return fallback()
    try {
      canvas.requestPointerLock()?.catch(fallback)
    } catch {
      fallback()
    }
  })

  function sample() {
    turn((held('ArrowRight') - held('ArrowLeft')) * DT * 2.4,
      (held('ArrowDown') - held('ArrowUp')) * DT * 1.8)
    const cmd = {
      forward: held('KeyW') - held('KeyS'),
      right: held('KeyD') - held('KeyA'),
      jump, yaw: view.yaw,
    }
    if (walk && !held('ShiftLeft') && !held('ShiftRight')) {
      const scale = .5 / Math.max(1, Math.hypot(cmd.forward, cmd.right))
      cmd.forward *= scale
      cmd.right *= scale
    }
    if (fire) {
      cmd.fire = shot || keys.has('KeyF') || keys.has('Mouse0')
      cmd.pitch = view.pitch
      shot = false
    }
    jump = false
    if (eliminate) cmd.eliminate = true
    eliminate = false
    return cmd
  }
  function stop() {
    suspend()
    if (locked()) doc.exitPointerLock()
  }
  return { view, sample, stop, clear, active: () => keys.size > 0 || jump || shot || eliminate }
}
