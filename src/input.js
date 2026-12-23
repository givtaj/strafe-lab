import { DT } from './movement.js'

const controls = new Set(['KeyW','KeyA','KeyS','KeyD','Space','KeyR','KeyH',
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Escape'])

export function bindControls(canvas, { wake, pause, restart, toggleHud, mode }) {
  const doc = canvas.ownerDocument
  const win = doc.defaultView
  const keys = new Set()
  let jump = false, drag = null
  const view = { yaw: 0, pitch: -.075 }
  const locked = () => doc.pointerLockElement === canvas
  const held = code => Number(keys.has(code))
  function clear() {
    keys.clear()
    jump = false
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
    if (!controls.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return
    e.preventDefault()
    if (e.repeat || keys.has(e.code)) return
    if (e.code === 'Escape') {
      if (locked()) doc.exitPointerLock()
      else suspend()
      return
    }
    if (e.code === 'KeyH') return toggleHud()
    if (e.code === 'KeyR') {
      clear()
      view.yaw = 0
      view.pitch = -.075
      restart()
      return
    }
    keys.add(e.code)
    if (e.code === 'Space') jump = true
    wake()
  })
  win.addEventListener('keyup', e => keys.delete(e.code))
  win.addEventListener('blur', suspend)
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) suspend() })
  doc.addEventListener('pointerlockchange', () => {
    drag = null
    if (locked()) wake()
    else suspend()
    mode(locked() ? 'locked' : 'free')
  })
  const fallback = () => mode('drag')
  doc.addEventListener('pointerlockerror', fallback)

  // A click requests capture. A deliberate drag works even without that permission.
  canvas.addEventListener('mousedown', e => {
    if (e.button !== 0 || locked()) return
    drag = { x: e.clientX, y: e.clientY, moved: false }
    wake()
  })
  doc.addEventListener('mousemove', e => {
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
    if (e.button !== 0 || !drag) return
    const capture = !drag.moved
    drag = null
    if (!capture) return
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
    jump = false
    return cmd
  }
  return { view, sample, active: () => keys.size > 0 || jump }
}
