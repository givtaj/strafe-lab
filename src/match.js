import { bindControls } from './input.js'
import { watchGraphics } from './loop.js'
import { advance } from './simulation.js'
import { HZ } from './movement.js'
import { renderer, stackedViews } from './render.js'
import { figures } from './runners.js'
import { updraftStyle } from './updraft.js'
import { connection } from './connection.js'
import { defaultLink, MAX_LAG, tracks } from './race.js'
import { playback, sampleAt } from './playback.js'
import { byId, set, pressed, status, matchUI } from './match-ui.js'

function start() {
  const canvas = byId('world')
  const world = tracks.get(new URLSearchParams(location.search).get('map') ?? 'sunwell')
  if (!world) throw Error('Unknown arena. Choose Sunwell or Updraft.')
  const vertical = world.id === 'updraft'
  const title = vertical ? world.name : 'Two runners'
  if (vertical) {
    document.body.classList.add('updraft')
    canvas.setAttribute('aria-label','Updraft vertical arena')
    set('map-title',title)
    set('room-name','M6 / Vertical arena')
    set('change-map','Two runners')
    byId('change-map').href = 'match.html'
    byId('open').href = 'match.html?map=updraft'
    byId('height').hidden = byId('received-height').hidden = false
    byId('world-source').href = 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/cgame/cg_predict.c#L345-L360'
    set('world-source','Pads ↗')
    byId('motion').setAttribute('aria-label','Height in metres over the past two seconds. Latest steps with snapshots. Drawn follows the displayed runner.')
  }
  const present = matchUI()
  const meshes = [figures(world), figures(world)]
  const makeRenderer = () => renderer(canvas, world.solids, vertical ? updraftStyle : null)
  let render = makeRenderer()
  const link = defaultLink()
  const opts = { link, predict: true, smooth: true, split: false, ghost: false, inspect: null, trackPeer: false }
  const presets = [...byId('presets').children]
  const slider = byId('rtt'), buffer = byId('buffer'), scrub = byId('scrub')
  let clock = null, remainder = 0, previous, net

  function modes() {
    for (const id of ['predict','smooth','split','ghost']) pressed(id,opts[id])
    byId('panes').classList.toggle('split',opts.split)
    byId('received-view').hidden = !opts.split
    if (vertical) {
      const owner = opts.split ? byId('predicted-view').querySelector('h2') : byId('progress')
      owner.append(byId('height'))
    }
    pressed('freeze',!!opts.inspect)
    byId('pause').hidden = byId('inspect').hidden = !opts.inspect
    byId('math').hidden = !opts.inspect
    byId('motion').hidden = !!opts.inspect
    buffer.disabled = !opts.smooth || !!opts.inspect
    document.body.classList.toggle('inspecting',!!opts.inspect)
  }

  function live() {
    if (!opts.inspect) return
    opts.inspect = null
    modes()
  }

  function inspect() {
    if (opts.inspect) return live()
    const c = net.client
    if (!c) return
    input.stop()
    // Keep consuming the live stream. The viewer owns only a bounded copy.
    opts.inspect = {
      ...c, history: c.history.slice(), pending: c.pending.slice(), predicted: { ...c.predicted },
    }
    scrub.min = Math.max(c.history[0].tick,c.latest.tick - .3*HZ)
    scrub.max = c.latest.tick
    scrub.value = opts.smooth ? c.cursor ?? c.latest.tick : c.latest.tick
    modes()
  }

  function lag(value) {
    live()
    link.rtt = Math.max(0, Math.min(MAX_LAG,value))
    slider.value = link.rtt
    set('delay',link.rtt + ' ms')
    set('one-way',link.rtt/2 + ' ms each way')
    for (const button of presets) pressed(button.id,+button.textContent === link.rtt)
    pressed('jitter',link.jitter)
    pressed('loss',link.loss)
  }

  function restart() {
    live()
    net.control('reset')
  }

  const actions = {
    KeyP() { live(); opts.predict = !opts.predict; modes() },
    KeyI() { live(); opts.smooth = !opts.smooth; modes() },
    KeyC() {
      if (!buffer.disabled) buffer.selectedIndex = (buffer.selectedIndex + 1) % buffer.length
    },
    KeyX() {
      if (!byId('track').disabled) opts.trackPeer = !opts.trackPeer
    },
    KeyV() { opts.split = !opts.split; modes() },
    KeyG() { opts.ghost = !opts.ghost; modes() },
    KeyJ() { link.jitter = !link.jitter; lag(link.rtt) },
    KeyL() { link.loss = !link.loss; lag(link.rtt) },
    BracketLeft() { lag(link.rtt - 50) },
    BracketRight() { lag(link.rtt + 50) },
    KeyB() { live(); net.control('route') },
    KeyT() {
      live()
      net.control('drill')
      input.stop()
      input.view.yaw = 0
      input.view.pitch = -.075
    },
    KeyF: inspect,
    KeyH() { document.body.classList.toggle('clean') },
  }

  function onClick(button, action) {
    button.addEventListener('mousedown', e => e.preventDefault())
    button.addEventListener('click',action)
  }
  for (const [id,key] of Object.entries({
    predict:'P', smooth:'I', split:'V', jitter:'J', loss:'L',
    block:'B', drill:'T', freeze:'F', resume:'F', ghost:'G',
  })) onClick(byId(id), actions['Key'+key])
  for (const [i,button] of presets.entries()) {
    button.id = 'lag-' + i
    button.title = (i+1) + ' · ' + button.textContent + ' ms added round trip'
    const select = actions['Digit' + (i+1)] = () => lag(+button.textContent)
    onClick(button,select)
  }
  slider.addEventListener('input', () => lag(slider.valueAsNumber))
  slider.addEventListener('pointerup', () => slider.blur())
  onClick(byId('track'), actions.KeyX)
  buffer.addEventListener('change', () => buffer.blur())
  modes()
  lag(link.rtt)

  // A menu, focus loss or pointer unlock releases controls. The race clock
  // runs independently in Node or the browser worker.
  const input = bindControls(canvas, {
    enabled: () => graphics.ready && !!net?.client,
    actions, walk: true, wake: live, pause() { net?.release() }, restart, mode() {},
  })
  const graphics = watchGraphics(canvas, input, () => { render = makeRenderer() }, () => {
    clock = null
    remainder = 0
    if (net.client) previous = { ...net.client.predicted }
  })
  net = connection(link, {
    status(message, mode) {
      opts.solo = mode === 'solo'
      status(message, mode)
      if (message !== 'Live') {
        input.stop()
        live()
        document.body.classList.remove('clean')
      }
    },
    join(c, resumed) {
      previous = { ...c.predicted }
      clock = null
      remainder = 0
      document.title = 'P' + (c.id+1) + ' · ' + title + ' · Strafe Lab'
      const me = c.latest.runners[c.id]
      input.view.yaw = resumed && !me.drill ? me.yaw : 0
    },
  }, world)
  for (const id of ['retry','rejoin']) onClick(byId(id),net.connect)
  document.addEventListener('visibilitychange', () => { clock = null })

  function frame(now) {
    const client = net.client
    const elapsed = clock === null ? 0 : (now - clock)/1000
    clock = now
    if (client && graphics.ready && !document.hidden) {
      remainder = advance(remainder, elapsed, () => {
        Object.assign(previous,client.predicted)
        net.sample(input.sample(),now)
      })
      net.send()
      const smooth = playback(client, now, Number(buffer.value))
      draw(opts.inspect ?? client, smooth)
    } else if (!client && graphics.ready && !document.hidden) {
      render(world.starts[0],input.view,0)
    }
    requestAnimationFrame(frame)
  }

  function draw(c, smooth) {
    const { latest, id, predicted } = c
    const me = latest.runners[id], mate = 1-id
    const raw = { ...latest, start: latest.tick, end: latest.tick, mix: 1, ghost: latest.bot.ghost }
    const view = opts.inspect ? sampleAt(c.history,scrub.valueAsNumber) : opts.smooth ? smooth : raw
    const local = { ...predicted }
    if (!opts.inspect) {
      const alpha = remainder * HZ
      for (const k of ['x','y','z']) local[k] = previous[k] + alpha * (local[k]-previous[k])
    }
    const drill = !opts.inspect && view.runners[id]?.generation === me.generation ? view.runners[id] : me
    const eye = me.drill ? drill : opts.predict ? local : me
    const layers = []
    function layer(sample) {
      const build = meshes[layers.length]
      layers.push(build(sample.runners[mate],sample.bot,opts.ghost && sample.ghost))
    }
    if (opts.split) layer(raw)
    layer(view)
    render(opts.split ? me : eye,input.view,me.passed,me.passed,false,opts.split ? eye : null,layers,c.lastRender/1000)
    byId('panes').classList.toggle('stacked',stackedViews(canvas))
    if (!document.body.classList.contains('clean')) {
      present(c,opts,view,eye,view.runners[mate],input.view.yaw)
    }
  }
  requestAnimationFrame(frame)
}

try {
  start()
} catch (error) {
  byId('error').hidden = false
  set('error',error.message)
  console.error(error)
}
