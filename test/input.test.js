import assert from 'node:assert/strict'
import test from 'node:test'
import { bindControls } from '../src/input.js'

function setup() {
  const canvas = new EventTarget()
  const doc = canvas.ownerDocument = new EventTarget()
  const win = doc.defaultView = new EventTarget()
  let pauses = 0
  const noop = () => {}
  const input = bindControls(canvas, { pause: () => pauses++, wake: noop, mode: noop })
  const press = (code, repeat = false) => {
    win.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat }))
  }
  return { input, press, win, doc, canvas, pauses: () => pauses }
}

for (const reason of ['blur', 'visibilitychange', 'pointerlockchange']) {
  test(reason + ' clears motion, turn, jump edges and dragging', () => {
    const { input, press, win, doc, canvas, pauses } = setup()
    press('KeyW')
    press('ArrowRight')
    press('Space')
    canvas.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0, clientX: 0, clientY: 0 }))
    assert.ok(input.active())
    doc.hidden = true
    const target = reason === 'blur' ? win : doc
    target.dispatchEvent(new Event(reason))
    press('KeyW', true)
    doc.dispatchEvent(Object.assign(new Event('mousemove'), { buttons: 1, clientX: 50, clientY: 0 }))
    assert.equal(pauses(), 1)
    assert.equal(input.active(), false)
    assert.deepEqual(input.sample(), { forward: 0, right: 0, jump: false, yaw: 0 })
  })
}

test('jump is consumed once and ignores key repeat', () => {
  const { input, press } = setup()
  press('Space')
  assert.equal(input.sample().jump, true)
  press('Space', true)
  assert.equal(input.sample().jump, false)
})
