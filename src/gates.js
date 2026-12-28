import { gates } from './course.js'

// The centre of the feet is the reference point. The posts and lintel
// belong to collision, so the opening excludes those faces.
export function contains({ min, max }, { x, y, z }) {
  return x > min[0] && x < max[0] && y >= min[1] && y < max[1] &&
    z >= min[2] && z <= max[2]
}

// The outbox lasts one simulation tick. Snapshot the values, never the player.
export function emit(run, type, data = {}) {
  run.outbox.push(Object.freeze({ type, tick: run.clock, ...data }))
}

export function sampleGates(run, courseGates = gates) {
  const { player } = run
  const previous = run.inside
  const contact = courseGates.find(gate => (!gate.grounded || player.grounded) && contains(gate.trigger, player))
  run.inside = contact?.id ?? null
  run.dwell = !contact ? 0 : previous === contact.id ? run.dwell + 1 : 1
  if (!contact || previous === contact.id) return
  // Keep the reason for a silent crossing visible even if the player has
  // already walked out between frames. It never enters the message stream.
  if (contact !== courseGates[run.passed]) {
    const spent = courseGates.indexOf(contact) < run.passed
    run.ignored = { id: contact.id, tick: run.clock, reason: spent ? 'spent' : 'out of order' }
    return
  }

  run.ignored = null
  run.passed++
  run.score++
  if (run.mode === 'race' && run.passed === courseGates.length) run.passed = 0
  emit(run, 'gate.enter', {
    id: contact.id, passed: run.passed, next: courseGates[run.passed]?.id ?? null,
    score: run.score, x: player.x, y: player.y, z: player.z,
  })
}

// Two independent recipients. Holding the lamps lets us inspect delivery
// while the simulation and the HUD continue to consume entries normally.
export function createReceivers() {
  const hud = { passed: 0, score: 0, tick: null }
  const lights = { passed: 0, tick: null, deliveredAt: null }
  const history = []
  const pending = []
  let held = false

  function updateLights(message, deliveredAt = message.tick) {
    lights.passed = message.passed
    lights.tick = message.tick
    lights.deliveredAt = deliveredAt
  }

  function receive(message) {
    history.unshift(message)
    if (history.length > 3) history.pop()
    if (message.type !== 'gate.enter' && message.type !== 'round.freeze') return
    hud.passed = message.passed
    hud.score = message.score
    hud.tick = message.tick
    if (held) pending.push(message)
    else updateLights(message)
  }

  function hold(value, clock) {
    held = value
    if (held) return
    for (const message of pending) updateLights(message, clock)
    pending.length = 0
  }

  return { hud, lights, history, receive, hold,
    get held() { return held },
    get queued() { return pending.length },
  }
}
