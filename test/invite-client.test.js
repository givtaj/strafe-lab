import test from 'node:test'
import assert from 'node:assert/strict'
import { gameFor, step, snapshot } from '../online/game.js'
import { parse } from '../online/protocol.js'
import { arenas } from '../src/versus.js'
import { HZ, move } from '../src/movement.js'
import { opponents, pack, predictor, reconcile, releaseLocal, sampleLocal } from '../src/versus-client.js'

function setup(mode='relay') {
  const client = predictor(mode,0), game = gameFor(mode)
  game.tick = 0
  const frame = ack => ({ ...snapshot(game), stage:'playing', round:1, acks:[ack,0] })
  reconcile(client,frame(0),0)
  return { client, game, frame }
}
const cmd = { forward:1,right:0,jump:false,yaw:0,pitch:0,fire:false }

test('a prediction replays unacknowledged movement, preserves a jump and converges after braking', () => {
  const {client,game,frame} = setup()
  const commands = Array.from({length:18},(_,i)=>({...cmd,jump:i===9}))
  for (const [i,c] of commands.entries()) {
    sampleLocal(client,c,i*8)
    const batch = pack(client)
    if (i%6 !== 5) assert.equal(batch,undefined)
    else {
      assert.equal(batch.first,i-4)
      assert.deepEqual(parse(JSON.stringify(batch),true),batch)
    }
  }
  const before = { ...client.predicted }
  for (let i=0; i<6; i++) step(game,[commands[i]])
  reconcile(client,frame(6),180)
  assert.equal(client.pending.length,12)
  assert.equal(client.predicted.y,before.y)
  assert.ok(client.predicted.y > 0 && !client.predicted.grounded)
  assert.equal(client.correction,0)
  assert.equal(client.wait,140)
  for (let i=6; i<18; i++) step(game,[commands[i]])
  reconcile(client,frame(18),220)
  assert.equal(client.pending.length,0)
  assert.deepEqual(client.predicted,game.players[0])
  for (let i=0; i<180; i++) step(game,[])
  reconcile(client,frame(18),1720)
  assert.equal(Math.abs(client.predicted.vz),0)
  assert.equal(client.predicted.grounded,true)
})

test('interpolation follows the short arc and never crosses a respawn', () => {
  const {client,game,frame} = setup()
  client.latest.players[1].yaw = Math.PI-.1
  const p = game.players[1]
  p.x += 2
  p.yaw = -Math.PI+.1
  game.tick = 12
  reconcile(client,frame(0),100)
  const middle = opponents(client,130)[1]
  assert.ok(Math.abs(middle.x-3) < 1e-8)
  assert.ok(Math.abs(middle.yaw-Math.PI) < 1e-8)
  p.generation++
  p.x = -9
  game.tick = 24
  reconcile(client,frame(0),200)
  assert.equal(opponents(client,230)[1].x,4)
  assert.equal(opponents(client,300)[1].x,-9)
})

test('pose updates cannot predict a gate receipt or leak a buffered key across a release', () => {
  const { client,game,frame } = setup('sunwell')
  for (let i=0; i<160; i++) {
    sampleLocal(client,cmd,i*8)
    pack(client)
  }
  assert.ok(client.predicted.z < 0)
  assert.equal(client.predicted.score,0)
  releaseLocal(client)
  assert.equal(client.seq,156)
  assert.equal(client.pending.length,0)
  assert.equal(client.predicted.z,10)
  game.tick = 160
  reconcile(client,frame(156),1450)
  for (let i=0; i<6; i++) sampleLocal(client,{...cmd,forward:0},1500)
  assert.equal(pack(client).first,157)
  assert.equal(client.predicted.z,10)
})

test('blocked links bound pending work and the next life discards stale prediction', () => {
  const { client,game,frame } = setup()
  for (let i=0; i<500; i++) sampleLocal(client,cmd,i)
  assert.equal(client.pending.length,240)
  assert.equal(pack(client).commands.length,12)
  const p = game.players[0]
  p.generation++
  p.x = 9
  game.tick = 15
  reconcile(client,frame(12),500)
  assert.equal(client.pending.length,0)
  assert.deepEqual(client.predicted,p)
  const newRound = { ...frame(0),round:2,tick:-360 }
  reconcile(client,newRound,600)
  assert.equal(client.history.length,1)
  assert.equal(client.seq,0)
})

test('the client rejects malformed snapshots and acknowledgments before moving its camera', () => {
  const {client,frame} = setup()
  const original = { ...client.predicted }
  const bad = frame(0)
  bad.players[1].z = NaN
  for (const invalid of [bad,frame(1),frame(-1),{...frame(0),tick:-10},{...frame(0),players:[]}]) {
    assert.throws(()=>reconcile(client,invalid,0))
    assert.deepEqual(client.predicted,original)
  }
})

test('predicted commands use the same solids and launch impulse in every arena', () => {
  for (const [mode,world] of arenas) {
    const {client,game} = setup(mode)
    const p = game.players[0]
    for (let i=0; i<120; i++) {
      move(p,cmd,world)
      p.stride += Math.hypot(p.vx,p.vz)/HZ
      sampleLocal(client,cmd,i)
    }
    assert.deepEqual(client.predicted,p)
  }
})
