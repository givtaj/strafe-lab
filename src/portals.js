import { play } from './loop.js'
import { createPlayer, move } from './movement.js'
import { buildBsp } from './bsp.js'
import { walkSpawn, walkSolids, cells, portals, walls } from './course.js'
import { portalRenderer } from './portal-render.js'
import { sightFan, wireframe } from './visibility.js'

const byId = id => document.getElementById(id)
const canvas = byId('world')
function set(id, text) {
  const node = byId(id)
  if (node.textContent !== text) node.textContent = text
}

function shape(parent, tag, attributes) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k,v] of Object.entries(attributes)) el.setAttribute(k, v)
  byId(parent).append(el)
  return el
}

function planView() {
  const regions = cells.map(({ id, x0, x1, z0, z1 }, i) => {
    const position = i % 2 ? { x: (x0+x1)/2, y: (z0+z1)/2+.7 } : { x: x0 + 1.86, y: z0 + 2.8 }
    shape('letters', 'text', position).textContent = id
    return shape('regions', 'rect', { x: x0, y: z0, width: x1-x0, height: z1-z0 })
  })
  function edge({ axis, at, lo, hi }) {
    return shape('edges', 'line', axis === 'x'
      ? { x1: at, x2: at, y1: lo, y2: hi }
      : { x1: lo, x2: hi, y1: at, y2: at })
  }
  for (const face of walls.flat()) if (!face.bottom) edge(face)
  const openings = portals.map(edge)
  const outlines = portals.map(() => shape('outlines', 'polygon', {}))
  return function update({ source, drawn, windows, cam }, yaw, guides) {
    for (const [i, region] of regions.entries()) {
      region.setAttribute('class', i === source ? 'here' : drawn[i] ? 'sent' : '')
    }
    byId('you').setAttribute('transform', `translate(${cam.eye[0]} ${cam.eye[2]}) rotate(${yaw*180/Math.PI})`)
    const heading = (Math.round(yaw*180/Math.PI) % 360 + 360) % 360
    set('pose', `X ${cam.eye[0].toFixed(2)}  Z ${cam.eye[2].toFixed(2)}  ${heading}°`)
    byId('fan').setAttribute('points', sightFan(cam).join(' '))
    for (const [index, outline] of outlines.entries()) {
      const opening = windows.find(w => w.index === index)
      const style = !opening ? '' : opening.depth === 1 ? 'near' : 'beyond'
      openings[index].setAttribute('class', 'portal ' + style)
      outline.setAttribute('class', style)
      const points = guides && opening ? opening.polygon.map(([x,y]) => [x,-y]).join(' ') : ''
      outline.setAttribute('points', points)
    }
  }
}

function xrayView() {
  const layer = byId('xray-layer')
  const paths = cells.map(() => shape('wires', 'path', {}))
  const labels = cells.map(() => layer.appendChild(document.createElement('span')))
  return function update({ view, potential, cam }, culling) {
    if (layer.hidden) return
    layer.classList.toggle('submitted', !culling)
    for (const [i, cell] of cells.entries()) {
      const label = labels[i]
      label.hidden = true
      if (view[i]) {
        paths[i].removeAttribute('d')
        continue
      }
      const { edges, centre } = wireframe(cam, cell)
      paths[i].setAttribute('d', edges.map(([[x,y],[u,v]]) => `M${x},${-y}L${u},${-v}`).join(''))
      // Only label rooms. The passages are often directly in front of them.
      if (i % 2 || !centre || centre.some(n => Math.abs(n) > .86)) continue
      label.hidden = false
      label.style.left = (1 + centre[0]) * 50 + '%'
      label.style.top = (1 - centre[1]) * 50 + '%'
      label.textContent = cell.id + ' · ' + (!culling ? 'Drawn anyway' : potential[i] ? 'Portal missed' : 'Outside PVS')
    }
  }
}

function guidance({ source, view }, culling, xray) {
  if (view.every(Boolean)) return 'All five cells pass the view test. Turn away from one passage and watch the draw list.'
  if (xray) {
    if (!culling) return 'Blue outlines show cells drawn despite failing the visibility tests. Press C to skip them again.'
    if (source === 0 && view[2]) return 'Look to the right for C’s coral outline. The bend blocks C from every spot in A. Walk into B to see around it.'
    if (source === 0 && view[1]) return 'B is in the PVS, but this angle hides its doorway. Strafe toward the centre and watch the coral outline disappear.'
    return 'Coral outlines mark skipped cells. Line up two openings to reveal a room. Press V to exit X-ray.'
  }
  if (!culling) return 'Culling is off. All five cells go to the GPU, even behind walls. Press C to filter again.'
  if (source % 2) return 'Both ends of this passage are portals. Turn around and watch the view test change while the PVS stays fixed.'
  if (source === 0) {
    if (!view[1]) return 'B is still possible from A. Turn toward passage 1 to bring its first portal back into view.'
    if (!view[2]) return 'You can see into passage 1, but its far opening is hidden. Strafe toward the centre to reveal B.'
    return 'Walk through the two openings into B. The bend keeps C out of A’s potentially visible set (PVS).'
  }
  if (source === 2) {
    if (view[4]) return 'Walk toward the gold rings in C. Press X to see whether skipping any cells changes the picture.'
    if (view[3]) return 'The first portal leads into passage 2. Line up both openings to bring C into view.'
    return 'Every cell is possible here. Follow the floor markings toward C and watch the triangle count as you turn.'
  }
  return 'Look back through passage 2. The bend hides A from here. Press C to draw every cell and X to compare.'
}

// Keep each column tied to the same cell as it enters and leaves the set.
function row(id) {
  const slots = cells.map(cell => {
    const span = document.createElement('span')
    span.title = cell.name
    byId(id).append(span)
    return span
  })
  return mask => {
    for (const [i, slot] of slots.entries()) {
      const label = mask[i] ? cells[i].id : '·'
      if (slot.textContent === label) continue
      slot.textContent = label
      slot.classList.toggle('absent', !mask[i])
    }
  }
}

function start() {
  const tree = buildBsp(walkSolids)
  const updateMap = planView()
  const updateXray = xrayView()
  const possible = row('potential'), inView = row('in-view'), sent = row('drawn')
  let render = portalRenderer(canvas)
  let player, moved, compare = false, culling = true, guides = true

  function toggle(id) {
    const button = byId(id)
    const on = button.getAttribute('aria-pressed') !== 'true'
    button.setAttribute('aria-pressed', String(on))
    button.querySelector('b').textContent = on ? 'On' : 'Off'
    return on
  }

  const actions = {
    KeyM() {
      const expanded = byId('inspector').classList.toggle('expanded')
      byId('enlarge').setAttribute('aria-pressed', String(expanded))
    },
    KeyC() { culling = toggle('cull'); redraw() },
    KeyP() { guides = toggle('portals'); redraw() },
    KeyV() {
      const layer = byId('xray-layer')
      layer.hidden = !layer.hidden
      byId('xray').setAttribute('aria-pressed', String(!layer.hidden))
      redraw()
    },
    KeyX() { compare = true; redraw() },
    KeyH() { document.querySelector('main').classList.toggle('clean') },
  }
  for (const [id, key] of [['enlarge', 'KeyM'], ['cull', 'KeyC'], ['portals', 'KeyP'],
    ['compare', 'KeyX'], ['xray', 'KeyV']]) {
    const button = byId(id)
    button.addEventListener('mousedown', e => e.preventDefault())
    button.addEventListener('click', actions[key])
  }

  const { redraw } = play(canvas, {
    actions, walk: true,
    reset() {
      moved = false
      byId('result').hidden = true
      player = createPlayer(walkSpawn)
      return player
    },
    step(cmd) {
      if (cmd.forward || cmd.right || cmd.jump) moved = true
      move(player, cmd, tree)
    },
    draw(eye, orientation) {
      const frame = render(eye, orientation, culling, compare)
      compare = false
      const { source, potential, view, drawn, triangles, total, difference } = frame
      updateMap(frame, orientation.yaw, guides)
      updateXray(frame, culling)
      set('room-id', cells[source].id)
      set('room', cells[source].name)
      set('tip', guidance(frame, culling, !byId('xray-layer').hidden))
      possible(potential)
      inView(view)
      sent(drawn)
      set('triangles', triangles.toLocaleString('en-US') + ' / ' + total.toLocaleString('en-US'))
      set('saved', ((1 - triangles/total)*100).toFixed(1) + '% skipped')
      byId('meter').firstElementChild.style.transform = 'scaleX(' + triangles/total + ')'
      if (difference != null) {
        const result = byId('result')
        result.hidden = false
        result.classList.toggle('changed', difference > 0)
        set('result', 'Last check · ' + difference + (difference === 1 ? ' pixel' : ' pixels') + ' changed')
      }
    },
    prompt(paused, mode) {
      const notice = byId('notice')
      notice.hidden = !paused && (moved || mode !== 'free')
      notice.classList.toggle('paused', paused)
      set('notice', paused ? 'Paused · Click or move to resume' : 'Click to lock the mouse or drag to look')
    },
    restore() { render = portalRenderer(canvas) },
  })
}

try {
  start()
} catch (error) {
  byId('error').hidden = false
  set('error', error.message)
  console.error(error)
}
