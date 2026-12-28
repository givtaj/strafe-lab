import assert from 'node:assert/strict'
import test from 'node:test'
import doorways, { sightline, strafe } from '../src/doorways.js'

test('moving out from the centre hides the marker at each near edge', () => {
  // The target is three times as far away as the opening.
  for (const [i, panel] of doorways.panels.entries()) {
    const threshold = 1.5 * panel.half
    for (const sign of [-1, 1]) {
      assert.ok(sightline(i, sign * (threshold - .01), false))
      assert.ok(!sightline(i, sign * (threshold + .01), false))
    }
  }
  assert.equal(sightline(0, 1.6, false), false)
  assert.equal(sightline(3, 1.6, false), true)
})

test('matching widths removes the sightline difference at every slider position', () => {
  for (let i = 0; i < doorways.panels.length; i++) {
    for (let step = -64; step <= 64; step++) {
      const offset = step / 20
      assert.equal(sightline(i, offset, true), Math.abs(offset) < 1.8)
    }
  }
})

test('A and D move one step, leaving browser shortcuts alone', () => {
  assert.equal(strafe({ code: 'KeyA' }), -1)
  assert.equal(strafe({ code: 'KeyD', repeat: true }), 1)
  assert.equal(strafe({ code: 'KeyW' }), 0)
  for (const modifier of ['altKey', 'metaKey', 'ctrlKey']) {
    assert.equal(strafe({ code: 'KeyD', [modifier]: true }), 0)
  }
})
