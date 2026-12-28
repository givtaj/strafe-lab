import { line, dot } from './plot.js'

const panels = [
  {
    game: 'Quake', half: 1.05, pixel: true,
    see: 'Flat stone faces and a coarse pixel grid give the arch a stepped silhouette.',
    play: 'Keep the distant marker in sight as you leave the middle of the passage.',
    engine: 'The software renderer traverses a BSP tree to find visible surfaces. The pixel grid here is an artistic choice.',
    source: 'id Software · BSP drawing',
    url: 'https://github.com/id-Software/Quake/blob/master/WinQuake/r_bsp.c',
    wall: '#745442', floor: '#493b34', trim: '#261f1b', sky: '#bd684b', light: '#ffac44',
  },
  {
    game: 'Half-Life', half: 1.35,
    see: 'A painted stripe and hazard markings frame a loading bay.',
    play: 'Use the stripe to anticipate the opening, then check the far side.',
    engine: 'GoldSrc maps store surfaces, lighting and visibility alongside entities that can make a doorway respond.',
    source: 'Valve SDK · BSP file layout',
    url: 'https://github.com/ValveSoftware/halflife/blob/master/utils/common/bspfile.h',
    wall: '#738887', floor: '#546064', trim: '#223139', sky: '#9acbd3', light: '#ffd067',
  },
  {
    game: 'Counter-Strike 1.6', half: .85,
    see: 'Sunlit plaster gives way to a shaded entrance.',
    play: 'Find the last position where you can watch the marker from cover.',
    engine: 'Counter-Strike shares GoldSrc with Half-Life. Team objectives give the same kind of opening a different role.',
    source: 'Valve · Team objectives',
    url: 'https://store.steampowered.com/app/10/CounterStrike/',
    wall: '#d6a467', floor: '#ac815d', trim: '#694831', sky: '#7fcfff', light: '#ffe0a6',
  },
  {
    game: 'Quake III Arena', half: 1.85,
    see: 'A curved rim and bright strips frame the entrance.',
    play: 'Track the marker through a strafe before the arch hides it.',
    engine: 'The engine can subdivide curved patches into triangles. This model draws the arch with short straight segments.',
    source: 'id Software · Curved surfaces',
    url: 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/renderer/tr_curve.c',
    wall: '#423a66', floor: '#33324e', trim: '#171530', sky: '#ea7261', light: '#5af6ff',
  },
]

// A horizontal ray from the eye at depth 0 to a diamond at depth 12.
// Its largest offset inside the passage is at the near edge, depth 4.
const front = 4, rear = 4.65, target = 12
const halfWidth = (index, match) => match ? 1.2 : panels[index].half

export function sightline(index, offset, match) {
  const edge = Math.abs(offset) * (target - front) / target
  return edge < halfWidth(index, match)
}

export function strafe({ code, altKey, metaKey, ctrlKey }) {
  if (altKey || metaKey || ctrlKey) return 0
  if (code === 'KeyA') return -1
  if (code === 'KeyD') return 1
  return 0
}

// An original perspective study, painted back to front at a fixed eye height.
function draw(ctx, index, offset, match) {
  const { wall, floor, trim, sky, light } = panels[index]
  const half = halfWidth(index, match)
  const stone = index === 0, bay = index === 1, courtyard = index === 2, arena = index === 3
  const X = (x, z) => 320 + (x - offset) * 340 / z
  const Y = (y, z) => 148 + (1.65 - y) * 340 / z
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function polygon(points, color) {
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  function fade(y0, y1, top, bottom) {
    const gradient = ctx.createLinearGradient(0, y0, 0, y1)
    gradient.addColorStop(0, top)
    gradient.addColorStop(1, bottom)
    return gradient
  }
  function halo(x, y, radius, color) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
    glow.addColorStop(0, color)
    glow.addColorStop(1, color.slice(0, 7) + '00')
    rect(x - radius, y - radius, radius * 2, radius * 2, glow)
  }

  // The distant skyline and floor grid move at different speeds during a strafe.
  rect(0, 0, 640, 185, fade(0, 170, sky, courtyard ? '#fff1c7' : '#ffc28c'))
  dot(ctx, X(-2.2, 26), 61, '#ffefc4', 30)
  for (let i = -10; i <= 10; i++) {
    const x = X(i * 2.5, 23), y = 90 + Math.cos(i * 11.6) * 28
    rect(x, y, 38, 100, courtyard ? '#c88957' : '#4a3949')
    rect(x - 2, y, 42, 4, trim)
    if (stone) polygon([[x, y], [x + 19, y - 51], [x + 38, y]], trim)
    if (bay) rect(x + 4, y - 40, 6, 40, '#344553')
    if (arena) {
      rect(x + 6, y - 33, 22, 33, trim)
      rect(x + 8, y - 30, 3, 25, light)
    }
    for (let j = 0; j < 3; j++) rect(x + 5 + j * 11, y + 12, 4, 14, light)
  }
  rect(0, 125, 640, 61, wall)
  rect(0, 125, 640, 5, trim)
  rect(0, 132, 640, 53, fade(132, 185, '#0000', '#0008'))
  rect(0, 185, 640, 135, fade(185, 320, floor, trim))
  for (let i = -7; i <= 7; i++) line(ctx, X(i, 15), 185, X(i, 3), 335, '#120f2277')
  for (let z = 4; z <= 15; z++) rect(0, Y(0, z), 640, 1, '#16142288')
  for (const sign of [-1, 1]) {
    const x = sign * (half - .28)
    line(ctx, X(x, 12), Y(0, 12), X(x, 3), Y(0, 3), light, arena ? 4 : 2)
  }
  const marker = X(0, target)
  halo(marker, 148, 36, '#dfff44aa')
  polygon([[marker, 128], [marker + 15, 148], [marker, 168], [marker - 15, 148]], '#132332')
  polygon([[marker, 133], [marker + 11, 148], [marker, 163], [marker - 11, 148]], '#e4ff39')
  dot(ctx, marker, 148, '#12202c', 3)

  function opening(z) {
    const points = [[X(-half, z), Y(0, z)]]
    const segments = arena ? 24 : stone ? 4 : 1
    for (let i = 0; i <= segments; i++) {
      const t = Math.PI * i / segments
      const top = arena ? 2.24 + 1.12 * Math.sin(t) : stone ? 2.34 + .8 * Math.sin(t) : 3.02
      points.push([X(-half * Math.cos(t), z), Y(top, z)])
    }
    return [...points, [X(half, z), Y(0, z)]]
  }
  const near = opening(front), far = opening(rear)
  // Inner faces are visible only through the front cutout.
  ctx.save()
  ctx.beginPath()
  for (const [x, y] of near) ctx.lineTo(x, y)
  ctx.clip()
  for (let i = 1; i < near.length; i++) {
    const surface = [near[i-1], near[i], far[i], far[i-1]]
    polygon(surface, trim)
    if (i === 1 || i === near.length - 1) polygon(surface, '#ffffff12')
  }
  ctx.restore()

  const bottom = Y(0, front)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, 640, bottom)
  ctx.moveTo(...near[0])
  for (const [x, y] of near) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.clip('evenodd')
  rect(0, 0, 640, bottom, wall)
  const size = stone ? 62 : arena ? 106 : 125
  const row = stone ? 32 : 70
  for (let j = 0; j < bottom / row; j++) {
    for (let i = -10; i <= 10; i++) {
      const x = X(0, front) + size * (i + (j % 2) * .5), y = bottom - (j + 1) * row
      const depth = Math.sin(i * 43 + j * 11)
      rect(x, y, size, row, 'rgba(0,0,0,' + (.09 + .08 * depth) + ')')
      if (courtyard && j >= 1) continue
      rect(x, y, size, 2, '#fff3')
      rect(x, y, 2, row, '#0006')
      rect(x, y + row - 2, size, 2, '#0008')
      if (bay || arena) {
        for (const dx of [7, size - 7]) dot(ctx, x + dx, y + 8, trim, 2)
      }
    }
  }
  if (bay) {
    rect(0, 112, 640, 31, '#d46b2f')
    rect(0, 146, 640, 5, '#d46b2f')
    for (let i = -15; i < 15; i++) {
      const x = X(0, front) + i * 41
      polygon([[x, 9], [x+22, 9], [x+9, 29], [x-13, 29]], trim)
    }
  }
  rect(0, bottom - 22, 640, 22, trim)
  if (courtyard) {
    const origin = X(0, front)
    polygon([[origin - 350, 0], [origin - 80, 0], [origin + 320, bottom],
      [origin - 350, bottom]], '#461e2335')
    for (const dy of [0, 10]) {
      ctx.beginPath()
      ctx.moveTo(origin - 580, dy)
      ctx.quadraticCurveTo(origin - 370, dy + 170, origin - 130, 32 + dy)
      ctx.strokeStyle = trim
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }
  if (stone) {
    // Chipped faces. The marks are anchored to the wall as the eye moves.
    let seed = 41
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
    for (let n = 0; n < 1800; n++) {
      const x = X(0, front) + random() * 1280 - 640
      rect(x, random() * bottom, random() * 9, 2, n % 3 ? '#11090131' : '#f9d79c33')
    }
  }
  if (arena) {
    for (const sign of [-1, 1]) {
      const x = X(sign * (half + 1.14), front)
      for (let n = 0; n < 4; n++) {
        const dx = x + n * 26 * sign
        polygon([[dx, 64], [dx + 15 * sign, 64], [dx + 70 * sign, 194],
          [dx + 55 * sign, 194]], n === 0 ? '#aab4ea' : trim)
      }
    }
  }
  rect(0, 0, 640, bottom, fade(0, bottom, '#02071508', '#08091766'))
  ctx.beginPath()
  for (const [x, y] of near) ctx.lineTo(x, y)
  ctx.lineWidth = 34
  ctx.lineJoin = 'bevel'
  ctx.strokeStyle = trim
  ctx.stroke()
  ctx.lineWidth = arena ? 8 : 3
  ctx.strokeStyle = arena ? light : '#ffffff45'
  ctx.stroke()
  ctx.restore()

  for (const side of [-1, 1]) {
    const x = X(side * (half + .69), front)
    if (courtyard) {
      rect(x - 26, 22, 52, 94, trim)
      for (let j = 0; j < 10; j++) rect(x - 22, 28 + j * 8, 44, 5, '#3c615b')
      rect(x - 31, 116, 62, 9, '#eac18a')
    } else {
      const length = arena ? 113 : stone ? 29 : 9
      rect(x - 13, 74, 26, length + 19, trim)
      halo(x, 82 + length / 2, 78, light + '62')
      rect(x - 6, 82, 12, length, light)
      rect(x - 3, 84, 6, length - 4, '#fffbd2')
    }
  }
  const width = (half * 2).toFixed(1)
  return width + ' m opening  ·  Centre ' + (sightline(index, offset, match) ? 'visible' : 'hidden')
}

export default {
  title: 'How far can you peek?',
  instruction: 'Strafe with A and D or drag the slider. Find where the diamond’s centre disappears, then match the widths and try again.',
  related: {
    text: 'All four studies use the same camera. The openings are our design choices. With widths matched, the sightline closes at the same offset regardless of surface detail. A BSP visibility set can still include a room when a particular point is hidden.',
    source: 'Quake III visibility',
    url: 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/renderer/tr_world.c',
  },
  label: 'Camera offset', min: -3.2, max: 3.2, step: .05, initial: .45,
  format: n => n.toFixed(2) + ' m',
  panels, draw,
}
