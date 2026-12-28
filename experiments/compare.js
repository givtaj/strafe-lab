import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { newRun, tick, courseTree } from '../src/simulation.js'
import { solids } from '../src/course.js'
import { lap, corner } from './routes.js'

export function record(commands, world) {
  const run = newRun()
  return commands.map(command => {
    const checks = tick(run, command, world)?.checks ?? 0
    const { player, ticks, passed } = run
    return { command: { ...command }, player: { ...player }, ticks, passed, checks,
      events: [...run.outbox] }
  })
}

export function compare(commands) {
  const full = record(commands, solids)
  const bsp = record(commands, courseTree)
  let fullChecks = 0, bspChecks = 0
  for (let i = 0; i < commands.length; i++) {
    const { checks: scanned, ...expected } = full[i]
    const { checks: selected, ...actual } = bsp[i]
    assert.deepEqual(actual, expected, 'BSP diverged at tick ' + (i + 1))
    fullChecks += scanned
    bspChecks += selected
  }
  return { fullChecks, bspChecks }
}

// Time whole replays without the trace copies or assertions.
function timeBatch(commands, world) {
  const repeats = Math.ceil(24000 / commands.length)
  const start = performance.now()
  for (let i = 0; i < repeats; i++) {
    const run = newRun()
    for (const command of commands) tick(run, command, world)
  }
  return (performance.now() - start) * 1e6 / (repeats * commands.length)
}

function benchmark(commands) {
  const worlds = [solids, courseTree]
  const samples = [[], []]
  // Alternate which solver runs first. Discard two warm-up pairs.
  for (let round = 0; round < 11; round++) {
    for (const i of round % 2 ? [1, 0] : [0, 1]) {
      const ns = timeBatch(commands, worlds[i])
      if (round >= 2) samples[i].push(ns)
    }
  }
  return samples.map(times => {
    times.sort((a, b) => a - b)
    return Math.round(times[Math.floor(times.length / 2)])
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [name, commands] of Object.entries({ lap, corner })) {
    const { fullChecks, bspChecks } = compare(commands)
    const saved = fullChecks - bspChecks
    const percent = (100 * saved / fullChecks).toFixed(1)
    const [full, bsp] = benchmark(commands)
    console.log(`${name} · ${commands.length} matching ticks`)
    console.log(`  Box checks      ${fullChecks} full → ${bspChecks} BSP · ${saved} saved (${percent}%)`)
    console.log(`  Median ns/tick  ${full} full → ${bsp} BSP`)
  }
}
