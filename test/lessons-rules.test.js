import assert from 'node:assert/strict'
import test from 'node:test'
import { phase } from '../src/rounds.js'
import agents, { choices } from '../src/agents.js'

test('the example round separates respawning from permission to move', () => {
  assert.equal(phase(0, 0).name, 'Spectate')
  assert.equal(phase(0, 11).name, 'Spectate')
  assert.equal(phase(0, 12).name, 'Freeze')
  assert.equal(phase(0, 15).name, 'Freeze')
  assert.equal(phase(0, 16).name, 'Move')
  assert.equal(phase(1, 1).name, 'Out')
  assert.equal(phase(1, 2).name, 'Move')
  assert.equal(phase(1, 12).name, 'Move')
})

test('the bot seeks ammo before the soldier needs to reload', () => {
  for (let ammo = agents.min; ammo <= agents.max; ammo += agents.step) {
    const selected = index => choices(index, ammo).filter(path => path.selected).map(path => path.name)
    assert.deepEqual(selected(0), [ammo === 0 ? 'Empty' : 'Ammo left'])
    // At 7 rounds left, 5 / 2 beats 7 / 3. At 8, 4 / 2 loses.
    assert.deepEqual(selected(1), [ammo <= 7 ? 'Ammo' : 'Health'])
  }
})
