import test from 'node:test'
import assert from 'node:assert/strict'
import { HZ, createPlayer, move } from '../src/movement.js'
import { newRun, tick } from '../src/simulation.js'
import { tracks, BATCH, defaultInput, takeBatch } from '../src/race.js'
import { createClient, accept, predict, gap, sampleAt } from '../src/playback.js'
import { createArena, join, snapshot, stepArena, submit } from '../server/arena.js'
import { newBot, botState, stepBot, changeRoute } from '../server/bot.js'
import { updraftStyle } from '../src/updraft.js'
import { figures } from '../src/runners.js'
import { routeCue } from '../src/match-ui.js'

const world = tracks.get('updraft')
const fullScan = Object.assign([...world.solids], { pads: world.pads, gates: world.gates })

// Keyboard only, facing north. Release the movement keys in flight. The
// recovery variant jumps too early, falls, then uses Return and West.
function route(recover = false) {
  const commands = []
  function hold(count, cmd = {}) {
    for (let i=0; i<count; i++) commands.push({ ...defaultInput(), ...cmd })
  }
  hold(136, { forward: .5 })
  hold(190)
  hold(215, { right: .5 })
  hold(190)
  hold(recover ? 125 : 170, { right: -1 })
  hold(1, { right: -1, jump: true })
  hold(recover ? 120 : 119, { right: -1 })
  hold(80)
  if (recover) {
    hold(138, { forward: -.5 })
    hold(190)
    hold(85, { right: -.5 })
    hold(200)
    hold(96, { right: -.5 })
    hold(186)
  }
  return commands
}

test('Updraft is finishable from both starts and a missed jump is recoverable on foot', () => {
  for (const [id,start] of world.starts.entries()) {
    for (const recover of [false,true]) {
      const run = newRun(), baseline = newRun()
      Object.assign(run.player,start)
      Object.assign(baseline.player,start)
      const events = [], launches = []
      for (const cmd of route(recover)) {
        const result = tick(run,cmd,world)
        tick(baseline,cmd,fullScan)
        assert.deepEqual(run.player,baseline.player)
        assert.deepEqual(run.outbox,baseline.outbox)
        if (result?.launch) launches.push(result.launch.name)
        if (recover && run.clock===1057) {
          assert.equal(run.player.y,0)
          assert.equal(run.passed,2)
        }
        for (const event of run.outbox) events.push([event.id,event.y])
      }
      assert.deepEqual(launches,recover ? ['Span','East','Return','West'] : ['Span','East'])
      assert.deepEqual(events,[['span',3.6],['east',7.2],['west',7.2]])
      assert.equal(run.ticks,recover ? 1889 : [989,984][id])
      assert.equal(run.player.grounded,true)
    }
  }
})

test('all five pads clear their lips from the centre through the rim', () => {
  for (const pad of world.pads) {
    for (let ring=0; ring<=10; ring++) {
      for (let sector=0; sector<90; sector++) {
        const angle = sector*Math.PI/45, r = (pad.radius-.0001)*ring/10
        const p = createPlayer({ x: pad.x+r*Math.cos(angle), y: pad.y, z: pad.z+r*Math.sin(angle) })
        assert.equal(move(p,{},world).launch,pad)
        let peak = 0
        for (let i=0; i<pad.ticks; i++) {
          assert.equal(p.grounded,false)
          assert.equal(move(p,{},world).launch,undefined)
          peak = Math.max(peak,p.y-pad.y)
        }
        assert.ok(peak>5.5 && peak<5.53)
        assert.equal(p.grounded,true)
        assert.equal(p.y,pad.y+pad.rise)
        assert.ok(Math.hypot(p.x-pad.targetX,p.z-pad.targetZ)<1e-8)
      }
    }
  }
})

test('the floor below the bridge never launches, scores or stops a runner crossing below a beacon', () => {
  const run = newRun()
  Object.assign(run.player,{ x:0, y:0, z:4 })
  for (let i=0; i<200; i++) {
    assert.equal(tick(run,{ forward:1 },world).launch,undefined)
    assert.equal(run.passed,0)
    assert.equal(run.player.y,0)
  }
  assert.ok(run.player.z < -8)
  const p = createPlayer({ x:0, y:0, z:0 })
  let peak=0
  for (let i=0; i<90; i++) {
    move(p,{ jump: i===0 },world)
    peak = Math.max(peak,p.y)
  }
  assert.ok(Math.abs(peak-1.15)<1e-8)
  assert.ok(p.grounded)
})

test('four ordinary jumps climb either side of the arena without using a lift', () => {
  for (const x of [-11,11]) {
    const p = createPlayer({ x, y:0, z:12.5 })
    const steps = []
    let jumps = 0
    for (let i=0; i<380; i++) {
      const before = p.grounded
      const jump = before && jumps<4 && p.z<10.83-2.65*jumps
      if (jump) jumps++
      assert.equal(move(p,{ forward:.5, jump },world).launch,undefined)
      if (!before && p.grounded) steps.push(p.y)
    }
    assert.deepEqual(steps,[.9,1.8,2.7,3.6])
  }
})

test('only a grounded prediction inside the next beacon awaits server confirmation', () => {
  for (const [passed,gate] of world.gates.entries()) {
    const p = createPlayer(gate)
    const waiting = routeCue({ passed },p,0,world)
    assert.deepEqual(waiting,['','0' + (passed+1) + ' · Awaiting server'])
    assert.equal(routeCue({ passed },{ ...p,grounded:false },0,world),null)
    assert.notDeepEqual(routeCue({ passed },{ ...p,y:0 },0,world),waiting)
    assert.notDeepEqual(routeCue({ passed:passed+1,finish:passed===2 ? 99 : null },p,0,world),waiting)
  }
})

test('the balcony prompt turns with the camera and a full-speed jump anywhere in its window clears the gap', () => {
  const p = createPlayer({ x:8, y:7.2, z:-10 })
  const me = { passed:2 }
  for (const [i,key] of ['A','S','D','W'].entries()) {
    assert.equal(routeCue(me,p,i*Math.PI/2,world)[0],'Shift + ' + key)
  }
  assert.equal(routeCue({ ...me,finish:1 },p,0,world),null)
  assert.equal(routeCue(me,{ ...p,x:0,vx:-4 },0,world)[1],'Run west')
  let options = 0
  for (let t=0; t<180 && p.grounded; t++) {
    const cue = routeCue(me,p,0,world)
    if (cue?.[0] === 'Space') {
      options++
      const attempt = { ...p }
      move(attempt,{ right:-1, jump:true },world)
      assert.equal(routeCue(me,attempt,0,world),null)
      for (let n=0; n<85 && !attempt.grounded; n++) move(attempt,{ right:-1 },world)
      assert.equal(attempt.y,7.2)
      assert.ok(attempt.x < -3.58)
    }
    move(p,{ right:-1 },world)
  }
  assert.ok(options >= 35 && options < 45)
})

test('after a fall, following the recovery keys reaches the return pad on either side', () => {
  for (const sign of [-1,1]) {
    const p = createPlayer({ x:sign*3.93,y:0,z:-10.32 })
    const keys = new Set()
    let launch
    for (let t=0; t<400 && !launch; t++) {
      const [key] = routeCue({ passed:2 },p,0,world)
      keys.add(key)
      const forward = key.includes('S') ? -.5 : key.includes('W') ? .5 : 0
      const right = key.includes('A') ? -.5 : key.includes('D') ? .5 : 0
      launch = move(p,{ forward,right },world).launch
    }
    assert.deepEqual([...keys],['S',sign<0 ? 'A' : 'D'])
    assert.equal(launch?.name,'Return')
    for (let i=0; i<launch.ticks; i++) move(p,{},world)
    assert.equal(p.y,3.6)
    assert.equal(routeCue({ passed:2 },p,0,world)[1],'West lift')
  }
})

test('the Updraft predictor and server agree through both flights at all lag presets', () => {
  const path = route()
  for (let rtt=0; rtt<=600; rtt+=50) {
    const arena = createArena(world)
    const seat = join(arena,0,{ rtt, jitter:true, loss:true })
    const c = createClient(0,snapshot(arena),0), out=[]
    let flights=0
    for (let i=0; i<path.length+120; i++) {
      const now = i*1000/HZ
      out.push(predict(c,path[i] ?? defaultInput(),now))
      if (out.length===BATCH) assert.ok(submit(arena,seat,takeBatch(out,c.seq,null,seat.link)))
      stepArena(arena,(_,frame)=>{
        if (!accept(c,frame,now)) return
        assert.equal(c.correction,0)
        if (!frame.runners[0].grounded) flights++
      })
    }
    assert.ok(flights>25)
    assert.equal(c.latest.runners[0].ticks,989)
    assert.equal(c.latest.runners[0].passed,3)
    assert.equal(c.latest.runners[0].finish,seat.finish)
    assert.equal(gap(c.predicted,seat.run.player),0)
    assert.throws(()=>accept(c,snapshot(createArena()),12000),/Unexpected map/)
  }
})

test('the bot takes the lift, the recording stays low and switching routes works mid-flight', () => {
  const arena = createArena(world)
  const bot = arena.bot
  const frames=[]
  for (let i=0; i<150; i++) {
    stepArena(arena)
    frames.push(snapshot(arena))
  }
  const sample = sampleAt(frames,147.5)
  assert.ok(sample.bot.y>4)
  assert.equal(sample.ghost.y,0)
  assert.equal(sample.bot.y,(frames[146].bot.y+frames[147].bot.y)/2)
  changeRoute(bot)
  for (let i=0; i<1200; i++) stepBot(bot)
  assert.equal(bot.last,botState(bot,0).baseline)
  assert.equal(bot.lastVia,false)
  changeRoute(bot)
  for (let i=0; i<1500; i++) stepBot(bot)
  assert.ok(bot.lastVia && bot.last>botState(bot,0).baseline)
  assert.equal(bot.replans,2)
})

test('Updraft meshes are finite and a runner on the span casts its shadow onto the span', () => {
  const staticMesh = updraftStyle.scene()
  assert.equal(staticMesh.length % 36,0)
  assert.ok(staticMesh.every(Number.isFinite))
  const runner = { ...createPlayer({ x:1,y:3.6,z:0 }), yaw:0, stride:0 }
  const bot = botState(newBot(world),0)
  const mesh = figures(world)(runner,bot,bot.ghost)
  assert.equal(mesh.length % 36,0)
  assert.ok(mesh.every(Number.isFinite))
  const heights = new Set()
  for (let i=0; i<mesh.length; i+=12) if (mesh[i+9]===14) heights.add(mesh[i+1].toFixed(3))
  assert.deepEqual([...heights],['3.622','0.022'])
})
