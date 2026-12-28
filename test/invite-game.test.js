import test from 'node:test'
import assert from 'node:assert/strict'
import { HZ, createPlayer, move } from '../src/movement.js'
import { arenas, colors, COUNTDOWN, limit, TARGET, COOLDOWN, standings } from '../src/versus.js'
import { lap } from '../experiments/routes.js'
import { gameFor, step, snapshot } from '../online/game.js'
import { distance, trace, shoot, visible, recordBodies, REWIND } from '../online/combat.js'
import { relayStyle } from '../src/relay.js'
import { weapon } from '../src/pulse.js'
import { figures } from '../src/runners.js'

function run(game, ticks, input = []) {
  for (let i=0; i<ticks; i++) step(game,input)
}
function duel() {
  const g = gameFor('relay')
  g.players[2] = g.players[3] = null
  g.tick = 0
  return g
}
const aim = Math.atan2(4,20)
const fire = { yaw:aim, pitch:0, fire:true }

test('a shared countdown ignores held controls and both human routes finish at the same tick', () => {
  const g = gameFor('sunwell')
  const before = snapshot(g)
  run(g,COUNTDOWN,[{ forward:1, jump:true }])
  assert.equal(g.tick,0)
  assert.deepEqual(g.players,before.players)
  for (const cmd of lap) step(g,[cmd,cmd])
  assert.deepEqual(g.players.slice(0,2).map(p=>p.finish),[666,666])
  assert.equal(g.done,false)
  run(g,10*HZ)
  assert.deepEqual(g.players.map(p=>p.finish),[666,666,1050,1355])
  assert.equal(g.done,true)
  const result = snapshot(g)
  run(g,240,lap)
  assert.deepEqual(snapshot(g),result)
})

test('Updraft is finishable by both human seats and both bots, with a timed DNF for an idle player', () => {
  const g = gameFor('updraft')
  run(g,COUNTDOWN)
  for (const [ticks,cmd] of [[136,{forward:.5}],[190,{}],[215,{right:.5}],[190,{}],
    [170,{right:-1}],[1,{right:-1,jump:true}],[200,{right:-1}]]) run(g,ticks,[cmd,cmd])
  run(g,120)
  assert.deepEqual(g.players.map(p=>p.finish),[989,984,739,1176])
  assert.equal(g.done,true)
  assert.deepEqual(standings(g.players,false).map(p=>p.id),[2,1,0,3])
  const solo = gameFor('updraft',true)
  run(solo,COUNTDOWN+limit('updraft'))
  assert.equal(solo.players[1],null)
  assert.equal(solo.players[0].finish,0)
  assert.equal(solo.done,true)
  assert.equal(standings(solo.players,false).at(-1).id,0)
})

test('race sensors ignore a shortcut through a later gate and a flyover', () => {
  for (const mode of ['sunwell','updraft']) {
    const g = gameFor(mode)
    g.tick = 0
    const p = g.players[0], gate = g.world.gates[1]
    Object.assign(p,createPlayer({ x:gate.x,y:gate.y??0,z:gate.z }))
    step(g,[])
    assert.equal(p.score,0)
    if (mode === 'updraft') {
      p.x = 0
      p.y = 4
      p.z = 0
      step(g,[])
      assert.equal(p.score,0)
    }
  }
})

test('Relay geometry and all four launch lanes match the full collision scan', () => {
  const world = arenas.get('relay')
  const full = Object.assign([...world.solids],{pads:world.pads})
  for (const pad of world.pads) {
    const p = createPlayer(pad), other = createPlayer(pad)
    for (let i=0; i<=pad.ticks; i++) {
      move(p,{},world)
      move(other,{},full)
      assert.deepEqual(p,other)
    }
    assert.ok(p.grounded && p.y === 3.6)
    assert.ok(Math.abs(p.x-pad.targetX) < .001 && Math.abs(p.z-pad.targetZ) < .001)
  }
  for (const spot of world.starts) {
    const p = createPlayer(spot)
    move(p,{},world)
    assert.deepEqual(p,createPlayer(spot))
  }
})

test('an angled pulse stops at the nearest player or solid, including rays parallel to walls', () => {
  const g = gameFor('relay')
  g.tick = 0
  const [shooter,enemy,nearby] = g.players
  assert.equal(trace(g,shooter,0).target,null)
  shooter.yaw = aim
  assert.equal(trace(g,shooter,0).target,enemy.id)
  Object.assign(nearby,{ x:-.8, z:4 })
  assert.equal(trace(g,shooter,0).target,nearby.id)
  Object.assign(shooter,{x:5,z:10,yaw:0})
  Object.assign(enemy,{x:5,z:-10})
  assert.equal(visible(g.world,shooter,enemy),false)
  const hit = trace(g,shooter,0)
  assert.equal(hit.target,null)
  assert.ok(Math.abs(hit.end[2]-6.7) < 1e-8)
  assert.equal(distance([0,2,0],[0,0,-1],[1,1,-2],[2,3,-1]),Infinity)
  assert.equal(distance([1,2,0],[0,0,-1],[1,1,-2],[2,3,-1]),1)
})

test('four pulses at the allowed cadence score once, then respawn with protection until firing', () => {
  const g = duel(), [a,b] = g.players
  run(g,COOLDOWN,[fire])
  assert.equal(b.hp,75)
  run(g,COOLDOWN*2+1,[fire])
  assert.equal(b.hp,0)
  assert.deepEqual([a.score,b.deaths],[1,1])
  assert.equal(g.effects.at(-1).frag,true)
  run(g,2*HZ-1,[fire])
  assert.equal(a.score,1)
  assert.ok(b.out)
  const spot = { ...b }
  step(g,[null,fire])
  assert.equal(b.out,0)
  assert.equal(b.hp,100)
  assert.equal(b.generation,1)
  assert.notDeepEqual([b.x,b.z],[spot.x,spot.z])
  assert.equal(b.shield,g.tick+HZ)
  assert.equal(g.effects.some(e => e.by===1),false)
  step(g,[null,fire])
  assert.equal(b.shield,0)
})

test('bounded hit rewind cannot target another life or fire through cover', () => {
  const g = duel(), [a,b] = g.players
  a.yaw = aim
  recordBodies(g)
  b.x = 9
  g.tick++
  assert.equal(trace(g,a,0).target,1)
  assert.equal(trace(g,a,1).target,null)
  b.generation++
  assert.equal(trace(g,a,0).target,null)
  b.generation--
  for (let i=0; i<REWIND; i++) { recordBodies(g); g.tick++ }
  assert.equal(trace(g,a,0).target,null)
  assert.equal(g.history.length,REWIND)
})

test('simultaneous shots allow a trade and the frag limit stops the match', () => {
  const g = duel(), [a,b] = g.players
  a.score = b.score = TARGET-1
  a.hp = b.hp = 25
  step(g,[fire,{...fire,yaw:Math.PI+aim}])
  assert.ok(g.done)
  assert.equal(a.score,TARGET)
  assert.equal(b.score,TARGET)
  assert.ok(g.effects.every(e=>e.frag))
})

test('two bots pursue, fire and score, including offline practice', () => {
  for (const solo of [false,true]) {
    const g = gameFor('relay',solo)
    run(g,COUNTDOWN+limit('relay'))
    const best = standings(g.players,true)[0]
    assert.equal(best.score,TARGET)
    assert.ok(best.id >= 2 && g.players[0].deaths > 0)
    assert.ok(g.players.slice(2).every(p=>p.score > 0 && p.stride > 0))
  }
})

test('the arena, held weapon, animated players and bursts have finite vertices', () => {
  const g = gameFor('relay')
  g.tick = 0
  g.players[0].yaw = aim
  shoot(g,[fire])
  const group = figures(g.world).party(g.players,g.players[0],true,colors,g.effects,0)
  const flash = weapon(25,1,1,5), rest = weapon(1000,-Infinity,0,0)
  assert.ok(flash.mesh.length > rest.mesh.length)
  for (const data of [relayStyle.scene(),group,flash.mesh,rest.mesh]) {
    assert.ok(data.length > 0 && data.length%36 === 0)
    assert.ok(data.every(Number.isFinite))
  }
})
