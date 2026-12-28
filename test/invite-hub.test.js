import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Hub, GRACE, IDLE, LIFETIME, MAX_ROOMS, MAX_SOCKETS } from '../online/hub.js'
import { parse } from '../online/protocol.js'
import { budget } from '../online/limits.js'
import { isInvite, PROTOCOL, TARGET } from '../src/versus.js'

function setup() {
  const hub = new Hub(randomUUID)
  let now = 0
  function open(body) {
    const log = []
    const peer = hub.open({
      send(value) { log.push(JSON.parse(value)) },
      close(code,reason) { log.push({ code,reason }) },
    },now)
    const send = packet => hub.receive(peer,JSON.stringify(packet),now)
    if (peer && body) send({ ...body, version:PROTOCOL })
    return { peer, log, get hello() { return log[0] }, get last() { return log.at(-1) },
      send, ready:() => send({ type:'ready', value:true }), drop:() => hub.close(peer,now) }
  }
  const create = (mode = 'relay') => open({ type:'create',mode })
  const join = (room,resume = null) => open({ type:'join',room,resume })
  function advance(ms) {
    const end = now+ms
    while (now < end) hub.update(now = Math.min(end,now+25))
  }
  function players(mode) {
    const a = create(mode), b = join(a.hello.room)
    a.ready()
    b.ready()
    advance(3000)
    return { a,b }
  }
  return { hub, open, create, join, advance, players }
}
const move = [1,0,false,0,0,false]
const batch = (first=1, length=6) => ({ type:'input', first, round:1, life:0, viewed:0,
  commands:Array(length).fill(move) })

test('room keys open two seats only, fresh rooms are independent and private tickets never broadcast', () => {
  const { create, join } = setup()
  const a = create(), b = join(a.hello.room), c = create('sunwell')
  assert.deepEqual([a.hello.id,b.hello.id,c.hello.id],[0,1,0])
  assert.equal(join(a.hello.room).last.reason,'full')
  assert.equal(join(randomUUID()).last.reason,'expired')
  assert.equal(join(c.hello.room,a.hello.ticket).hello.id,1)
  a.ready()
  assert.equal(a.last.stage,'lobby')
  assert.deepEqual(b.last.seats,['ready','here'])
  b.ready()
  assert.equal(b.last.stage,'playing')
  assert.equal(c.last.stage,'lobby')
  for (const data of [...a.log.slice(1), ...b.log.slice(1)]) {
    for (const secret of [a.hello.room,a.hello.ticket,b.hello.ticket]) {
      assert.ok(!JSON.stringify(data).includes(secret))
    }
  }
})

test('queued inputs move once per server tick, release retires queued commands and prevents stuck inputs', () => {
  const { players, advance } = setup()
  const {a,b} = players('sunwell')
  assert.equal(a.last.tick,0)
  a.send(batch(1,12))
  a.send(batch(13,12))
  a.send(batch(25,12))
  advance(50)
  assert.equal(b.last.tick,6)
  assert.equal(a.last.acks[0],18)
  assert.deepEqual(b.last.players,a.last.players)
  assert.ok(a.last.players[0].z < 10 && a.last.players[0].z > 9.8)
  a.send({type:'release'})
  advance(700)
  assert.equal(b.last.acks[0],36)
  assert.equal(b.last.players[0].vz,0)
  assert.equal(b.last.players[1].z,10)
  a.send(batch(39))
  assert.equal(a.last.reason,'protocol')
  assert.equal(b.last.stage,'paused')
})

test('a disconnect freezes the match, reconnect rotates a ticket and a stale tab cannot claim the seat', () => {
  const { players, advance, join } = setup()
  const { a,b } = players()
  b.send(batch())
  advance(50)
  b.drop()
  const paused = a.last
  assert.equal(paused.stage,'paused')
  advance(1300)
  assert.deepEqual(a.last,paused)
  assert.equal(join(b.hello.room).last.reason,'full')
  const back = join(b.hello.room,b.hello.ticket)
  assert.equal(back.hello.id,1)
  assert.notEqual(back.hello.ticket,b.hello.ticket)
  assert.equal(back.last.tick,paused.tick)
  assert.deepEqual(back.last.players,paused.players)
  assert.deepEqual(back.last.acks,[0,0])
  assert.equal(join(b.hello.room,b.hello.ticket).last.reason,'full')
  const newTab = join(back.hello.room,back.hello.ticket)
  assert.equal(back.last.reason,'replaced')
  assert.equal(newTab.hello.id,1)
  advance(100)
  assert.equal(a.last.tick,paused.tick+12)
})

test('a lost partner can be replaced only after grace, a voluntary departure releases immediately', () => {
  const { players, join, advance, hub } = setup()
  const {a,b} = players()
  a.drop()
  for (let i=0; i<GRACE; i+=5000) {
    b.send({type:'ping'})
    advance(5000)
  }
  assert.equal(b.last.stage,'lobby')
  assert.deepEqual(b.last.seats,['open','here'])
  const back = join(b.hello.room)
  assert.equal(back.hello.id,0)
  back.send({type:'leave'})
  b.send({type:'leave'})
  assert.equal(hub.rooms.size,0)
  assert.equal(hub.peers.size,0)
})

test('a rematch resets scores, generations and queues and ignores controls from the old round', () => {
  const { players, advance } = setup()
  const {a,b} = players()
  const game = a.peer.room.game
  game.players[0].score = TARGET-1
  game.players[1].hp = 25
  a.send({...batch(1,1),commands:[[0,0,false,Math.atan(.2),0,true]]})
  advance(50)
  assert.equal(b.last.stage,'result')
  assert.equal(b.last.players[0].score,TARGET)
  b.ready()
  a.ready()
  assert.equal(a.last.round,2)
  assert.deepEqual(a.last.acks,[0,0])
  assert.ok(a.last.players.every(p=>!p.out && !p.score && !p.deaths && p.hp===100))
  advance(3000)
  a.send(batch())
  advance(100)
  assert.equal(b.last.players[0].z,10)
  assert.equal(a.last.acks[0],0)
})

test('expiry and limits bound lobby, room and incomplete socket lifetime', () => {
  const { hub, open, create, advance } = setup()
  const empty = open()
  advance(6000)
  assert.ok(!hub.peers.has(empty.peer))
  const rooms = Array.from({length:MAX_ROOMS},()=>create())
  assert.equal(create().last.reason,'busy')
  while (hub.peers.size < MAX_SOCKETS) open()
  assert.equal(open().peer,null)
  for (let i=0; i<IDLE; i+=10000) {
    for (const a of rooms) a.send({type:'ping'})
    advance(10000)
  }
  assert.ok(rooms.every(a=>a.last.reason==='expired'))
  assert.equal(hub.rooms.size,0)
  const host = create()
  for (let i=0; i<LIFETIME; i+=10000) {
    host.send({type:'ready',value:i%20000===0})
    advance(10000)
  }
  assert.equal(host.last.reason,'expired')
  assert.equal(hub.rooms.size,0)
})

test('untrusted messages reject extra fields, invalid controls, oversized frames and rapid sends', () => {
  const valid = batch()
  assert.deepEqual(parse(JSON.stringify(valid),true),valid)
  for (const bad of [{...valid,position:42},{...valid,commands:[]},batch(1,13),
    {...valid,commands:[[1,0,true,9,0,true]]},{...valid,commands:[[0,0,1,0,0,true]]},
    {...valid,commands:[[1,-4,false,0,0,false]]},{...valid,commands:[[0,0,true,0,null,false]]},
    {...valid,commands:[[0,0,false,0,1.5,true]]},{type:'ready',value:true,score:1},
    {type:'ping',room:'bad'},{type:'join',version:PROTOCOL}]) {
    assert.equal(parse(JSON.stringify(bad),true),null)
  }
  for (const value of ['x','null',' '.repeat(2049),new Uint8Array(20)]) assert.equal(parse(value,false),null)
  const { open, create } = setup()
  assert.equal(open({type:'create',mode:'__proto__'}).last.reason,'protocol')
  const a = create()
  assert.ok(isInvite(a.hello.room))
  assert.equal(isInvite(a.hello.room+'?token=a'),false)
  for (let i=0; i<60; i++) a.send({type:'ping'})
  assert.equal(a.last.reason,'rate')
})

test('daily reservations survive an object restart, store only aggregate counters and roll at UTC midnight', () => {
  const kv = new Map()
  const store = { get:k=>structuredClone(kv.get(k)), put:(k,v)=>kv.set(k,structuredClone(v)) }
  const first = budget(store)
  assert.ok(first(0,true) && first(0))
  assert.deepEqual([...kv.values()],[{day:0,sockets:10,messages:1000}])
  const second = budget(store)
  for (let i=0; i<2990; i++) assert.ok(second(1,true))
  assert.equal(second(1,true),false)
  for (let i=0; i<359000; i++) assert.ok(second(1))
  assert.equal(second(86399999),false)
  assert.ok(second(86400000,true) && second(86400000))
  assert.deepEqual([...kv.values()],[{day:1,sockets:10,messages:1000}])
})
