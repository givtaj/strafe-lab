import assert from 'node:assert/strict'
import test from 'node:test'
import { bindControls } from '../src/input.js'
import { watchGraphics } from '../src/loop.js'

function setup(callbacks = {}) {
  const canvas = new EventTarget()
  const doc = canvas.ownerDocument = new EventTarget()
  const win = doc.defaultView = new EventTarget()
  let pauses = 0
  const noop = () => {}
  const input = bindControls(canvas, { pause: () => pauses++, wake: noop, mode: noop, ...callbacks })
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

test('Command releases held controls even if the shortcut swallows keyup', () => {
  const { win, input, press } = setup({ walk: true, eliminateButton: new EventTarget() })
  for (const code of ['MetaLeft', 'MetaRight']) {
    for (const key of ['ShiftLeft', 'KeyW', 'ArrowRight', 'Space', 'KeyK']) press(key)
    assert.ok(input.active())
    const command = Object.assign(new Event('keydown', { cancelable: true }),
      { code, key: 'Meta', metaKey: true })
    win.dispatchEvent(command)
    assert.equal(command.defaultPrevented, false)
    win.dispatchEvent(Object.assign(new Event('keyup'), { code, key: 'Meta' }))
    press('KeyW', true)
    assert.equal(input.active(), false)
    assert.deepEqual(input.sample(), { forward: 0, right: 0, jump: false, yaw: 0 })
    press('KeyW')
    assert.equal(input.sample().forward, .5)
    win.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyW' }))
  }
})

test('the BSP map toggles once per press without resuming or moving', () => {
  let visible = false
  const { input, press } = setup({
    actions: { KeyB() { visible = !visible } },
    wake() { assert.fail('map should not resume a paused run') },
  })
  press('KeyB')
  press('KeyB', true)
  assert.ok(visible)
  assert.equal(input.active(), false)
  press('KeyB')
  assert.ok(!visible)
})

test('walking keeps the same target speed on diagonals and Shift restores a run', () => {
  const { press, input, win } = setup({ walk: true })
  press('KeyW')
  assert.equal(input.sample().forward, .5)
  press('KeyD')
  const { forward, right } = input.sample()
  assert.ok(Math.abs(Math.hypot(forward, right) - .5) < 1e-12)
  press('ShiftLeft')
  assert.equal(input.sample().forward, 1)
  win.dispatchEvent(Object.assign(new Event('keyup'), { code: 'ShiftLeft' }))
  assert.deepEqual(input.sample(), { forward, right, jump: false, yaw: 0 })
  press('ShiftRight')
  win.dispatchEvent(new Event('blur'))
  press('KeyD')
  assert.equal(input.sample().right, .5)
})

test('visibility controls neither wake a paused camera nor consume a jump edge', () => {
  let wakes = 0, events = ''
  const actions = {}
  for (const code of ['KeyC', 'KeyP', 'KeyX', 'KeyH', 'KeyM', 'KeyV']) actions[code] = () => { events += code }
  const { press, input } = setup({ walk: true, wake: () => wakes++, actions })
  press('Space')
  for (const key of Object.keys(actions)) {
    press(key)
    press(key, true)
  }
  assert.equal(wakes, 1)
  assert.equal(events, 'KeyCKeyPKeyXKeyHKeyMKeyV')
  assert.ok(input.sample().jump)
})

test('a gate breakpoint clears motion and one-shot elimination, including on key repeat', () => {
  const { press, input, pauses, doc, canvas } = setup({ eliminateButton: new EventTarget() })
  press('KeyK')
  assert.ok(input.sample().eliminate)
  press('KeyK', true)
  assert.ok(!input.sample().eliminate)
  press('KeyW')
  press('Space')
  doc.pointerLockElement = canvas
  doc.exitPointerLock = () => { doc.pointerLockElement = null }
  input.stop()
  assert.equal(pauses(), 1)
  assert.equal(doc.pointerLockElement, null)
  press('KeyW', true)
  assert.ok(!input.active())
  assert.deepEqual(input.sample(), { forward: 0, right: 0, jump: false, yaw: 0 })
  const regular = setup()
  regular.press('KeyK')
  assert.ok(!regular.input.active())
})

test('gate inspection shortcuts fire once per press and never resume movement', () => {
  const presses = []
  const codes = ['KeyT', 'KeyF', 'KeyL', 'KeyN']
  const actions = Object.fromEntries(codes.map(code => [code, () => presses.push(code)]))
  const { press, input } = setup({ actions, wake() { assert.fail('unexpected resume') } })
  for (const code of codes) {
    press(code)
    press(code, true)
  }
  assert.deepEqual(presses, codes)
  assert.equal(input.active(), false)
})

test('network controls and a focused slider leave the camera and jump edge alone', () => {
  const calls = []
  const codes = ['KeyP','KeyV','KeyF','KeyN','KeyX','KeyJ','KeyL','BracketLeft','BracketRight',
    'Digit1','Digit2','Digit3','Digit4','Digit5']
  const actions = Object.fromEntries(codes.map(code => [code, () => calls.push(code)]))
  let wakes = 0
  const { win, input, press } = setup({ actions, wake() { wakes++ } })
  press('Space')
  for (const code of codes) {
    press(code)
    press(code, true)
  }
  assert.deepEqual(calls, codes)
  win.type = 'range'
  const right = Object.assign(new Event('keydown', { cancelable: true }), { code: 'ArrowRight' })
  win.dispatchEvent(right)
  assert.equal(right.defaultPrevented, false)
  assert.equal(wakes, 1)
  assert.deepEqual(input.sample(), { forward: 0, right: 0, jump: true, yaw: 0 })
  win.type = ''
  press('ArrowRight')
  assert.ok(input.sample().yaw > 0)
})

test('a focused interpolation buffer uses arrow keys and space without walking or jumping', () => {
  const { win, input, press } = setup({ walk: true, wake() { assert.fail('unexpected movement') } })
  win.tagName = 'SELECT'
  press('ArrowRight')
  press('Space')
  assert.equal(input.active(), false)
  assert.deepEqual(input.sample(), { forward: 0, right: 0, jump: false, yaw: 0 })
})

test('focused native controls retain keyboard actions and a captured game gets them back', () => {
  const { win, input, press, doc, canvas } = setup()
  for (const tagName of ['SUMMARY', 'BUTTON', 'SELECT', 'INPUT', 'TEXTAREA']) {
    win.tagName = tagName
    const space = Object.assign(new Event('keydown', { cancelable: true }), { code: 'Space' })
    win.dispatchEvent(space)
    assert.ok(!space.defaultPrevented)
    if (tagName !== 'SUMMARY' && tagName !== 'BUTTON') press('KeyW')
    assert.ok(!input.active())
  }
  const composing = Object.assign(new Event('keydown'), { code: 'KeyW', isComposing: true })
  doc.pointerLockElement = canvas
  win.dispatchEvent(composing)
  assert.ok(!input.active())
  press('Space')
  assert.equal(input.sample().jump, true)
})

test('graphics loss releases controls, rejects late capture and requires fresh input on recovery', () => {
  const alert = { hidden: true }
  const order = []
  const { input, canvas, doc, press } = setup({ enabled: () => graphics.ready })
  doc.getElementById = id => { assert.equal(id, 'error'); return alert }
  doc.exitPointerLock = () => { doc.pointerLockElement = null }
  const graphics = watchGraphics(canvas, input, () => order.push('build'), () => order.push('draw'))
  doc.pointerLockElement = canvas
  press('KeyW')
  press('Space')
  assert.ok(input.active())
  const loss = new Event('webglcontextlost', { cancelable: true })
  canvas.dispatchEvent(loss)
  assert.ok(loss.defaultPrevented && !graphics.ready && !alert.hidden)
  assert.equal(doc.pointerLockElement, null)
  doc.pointerLockElement = canvas
  doc.dispatchEvent(new Event('pointerlockchange'))
  assert.equal(doc.pointerLockElement, null)
  press('KeyD')
  press('Space')
  assert.ok(!input.active())
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.ok(graphics.ready && alert.hidden)
  assert.deepEqual(order, ['build', 'draw'])
  press('KeyW', true)
  assert.deepEqual(input.sample(), { forward: 0, right: 0, jump: false, yaw: 0 })
  press('KeyW')
  assert.equal(input.sample().forward, 1)
})

test('a failed graphics rebuild keeps gameplay blocked and shows a recovery action', () => {
  const { input, canvas, doc } = setup()
  const alert = {}
  doc.getElementById = () => alert
  const graphics = watchGraphics(canvas, input, () => { throw Error('unavailable') },
    () => assert.fail('unexpected redraw'))
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  assert.ok(!graphics.ready && !alert.hidden)
  assert.match(alert.textContent, /Reload/)
})

test('shots require capture or F, include quick taps and clear on loss of control', () => {
  const { input, press, win, doc, canvas } = setup({ fire:true })
  const down = () => canvas.dispatchEvent(Object.assign(new Event('mousedown'),{ button:0 }))
  const up = () => doc.dispatchEvent(Object.assign(new Event('mouseup'),{ button:0 }))
  down()
  up()
  assert.equal(input.sample().fire,false)
  doc.pointerLockElement = canvas
  down()
  up()
  assert.equal(input.sample().fire,true)
  assert.equal(input.sample().fire,false)
  for (const reason of ['blur','pointerlockchange','visibilitychange']) {
    down()
    press('KeyF')
    assert.ok(input.sample().fire)
    assert.ok(input.sample().fire)
    doc.hidden = reason === 'visibilitychange'
    if (reason === 'pointerlockchange') doc.pointerLockElement = null
    const target = reason === 'blur' ? win : doc
    target.dispatchEvent(new Event(reason))
    assert.equal(input.sample().fire,false)
    doc.hidden = false
    doc.pointerLockElement = canvas
  }
  press('KeyF')
  win.dispatchEvent(Object.assign(new Event('keyup'),{ code:'KeyF' }))
  assert.ok(input.sample().fire)
  assert.equal(input.sample().fire,false)
  press('KeyR')
  assert.equal(input.active(),false)
})

test('respawn clears fire and jump without forcing a new pointer capture', () => {
  const {input,doc,press,canvas} = setup({fire:true})
  doc.pointerLockElement = canvas
  press('Space')
  press('KeyF')
  input.clear()
  assert.equal(input.active(),false)
  assert.equal(doc.pointerLockElement,canvas)
  const cmd = input.sample()
  assert.equal(cmd.fire,false)
  assert.equal(cmd.jump,false)
})
