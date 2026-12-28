import { createMesh } from './scene.js'
import { cells, portals, walls } from './course.js'

const plaster = 1, deck = 2, steel = 3, lamp = 4, print = 8, glass = 9
const ink = 0x172b38, iron = 0x384957, cream = 0xfff2d6, cyan = 0x71fff0
const accents = [0xe75927, 0x78949a, 0x087b84, 0x78949a, 0x394680]
const bases = [0xe7ded0, 0x435564, 0xc1d4cd, 0x435564, 0x96a6be]
const floors = [0x929d9e, 0x526372, 0x7d9696, 0x526372, 0x566583]
const rooms = [cells[0], cells[2], cells[4]]
// The last row holds three wide doorway signs. Match their 6:1 aspect
// so the mip filter preserves horizontal strokes even across the room.
const band = 1/6
const signRow = i => 3 + (i + .5)/3 - band/2

export function signs() {
  const atlas = document.createElement('canvas')
  atlas.width = 512
  atlas.height = 512 * 4
  const ctx = atlas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  for (const [i, room] of rooms.entries()) {
    const name = room.name.toUpperCase()
    ctx.font = '900 438px Arial, sans-serif'
    ctx.fillText(room.id, 256, i * 512 + 365)
    ctx.font = 'bold 54px Arial, sans-serif'
    ctx.fillText(name.split('').join(' '), 256, i * 512 + 460, 466)
    ctx.fillText(room.id + '  /  ' + name, 256, (signRow(i) + band/2) * 512 + 19, 468)
  }
  return atlas
}

export function buildSwitchback() {
  const { vertices, quad, box } = createMesh()

  // Local wall coordinates. U runs towards the viewer's right and D towards
  // the viewer. Keep all wall trim shallower than the player's radius.
  function wall(axis, at, inward, centre) {
    const n = axis === 'x' ? [inward, 0, 0] : [0, 0, inward]
    function pt(u, y, d) {
      return axis === 'x' ? [at + d * inward, y, centre - u * inward]
        : [centre + u * inward, y, at + d * inward]
    }
    function panel(u, y, w, h, d, color, kind = 0, tile = 0, rows = 1) {
      const l = u - w/2, r = u + w/2
      quad(pt(l,y,d), pt(r,y,d), pt(r,y+h,d), pt(l,y+h,d), n, color, kind, tile, rows)
    }
    function bar(u, y, w, h, depth, color, kind = steel) {
      const a = pt(-w/2 + u, y, 0), b = pt(w/2 + u, y, depth)
      box(Math.min(a[0],b[0]), y, Math.min(a[2],b[2]), Math.abs(b[0]-a[0]),
        h, Math.abs(b[2]-a[2]), color, kind)
    }
    function chevrons(u, y, sign, color) {
      for (let i = -1; i <= 1; i++) {
        const x = u + i * .58
        for (const dy of [-.7, .7]) {
          quad(pt(x+.31*sign,y,.046),pt(x-.18*sign,y+dy,.046),
            pt(x-.5*sign,y+dy,.046),pt(x-.01*sign,y,.046),n,color)
        }
      }
    }
    return { panel, bar, chevrons, n, pt }
  }

  function surround(i, face) {
    const { lo, hi, bottom, axis, at, inward } = face
    const width = hi - lo, height = cells[i].height
    const { panel, bar } = wall(axis, at, inward, (lo+hi)/2)
    panel(0, bottom, width, height-bottom, 0, bases[i], plaster)
    if (bottom === 0) {
      bar(0, 0, width, .22, .065, ink)
      panel(0, .28, width, .05, .01, iron)
    }
    if (i % 2) {
      // Repeated ribs give the passage a readable depth at a glance.
      for (const u of [-1.76, -.59, .59, 1.76]) {
        bar(u, .22, .14, height - .22, .055, ink)
        panel(u, .43, .052, 2.71, .06, cyan, lamp)
      }
      panel(0, .56, width, .1, .02, cream)
    } else {
      bar(0, height - .45, width, .45, .14, iron)
      panel(0, height - .5, width, .043, .025, 0xffefbf, lamp)
      if (width > 9) {
        for (const u of [-5.64, -3.86, 3.86, 5.64]) bar(u, .22, .16, 5.83, .11, iron)
        for (const u of [-4.75, 4.75]) {
          panel(u, .4, 1.53, 5.58, .01, ink)
          for (let j = 0; j < 19; j++) bar(u, .49 + j*.28, 1.45, .088, .09, iron)
        }
      }
    }
  }

  function doorway(i, index, destination) {
    const { axis, at, lo, hi, top } = portals[index]
    const inward = (axis === 'z' ? 1 : -1) * (index < i ? -1 : 1)
    const { panel, bar } = wall(axis, at, inward, (lo+hi)/2)
    const width = hi-lo
    for (const sign of [-1,1]) {
      bar(sign * (width/2 + .16), 0, .32, top, .16, ink)
      panel(sign * (width/2 + .105), .12, .058, top - .12, .165, cyan, lamp)
      for (let j = 0; j < 5; j++) {
        panel(sign * (width/2 + .23), .22 + j*.126, .09, .055, .165, cream)
      }
    }
    bar(0, top, width+.64, .62, .16, ink)
    panel(0, top+.04, width+.45, .047, .165, cyan, lamp)
    panel(0, top+.14, 2.55, .424, .169, cream, print, signRow(destination), band)
    const u = index < i ? 3.88 : -3.88
    panel(u, .35, 3.8, 5.7, .012, accents[i], plaster)
    panel(u, 1.07, 3.48, 3.48, .021, cream, print, i/2)
    const other = -u
    panel(other, 1.24, 3.8, .26, .012, accents[i])
    panel(other, 1.58, 3.8, .05, .012, accents[i])
    for (let j = -4; j <= 4; j++) {
      panel(other + j * .18, 3.5, .092, 1.68, .01, iron)
    }
  }

  function skylight({ x0, x1, z0, z1, height }, tunnel) {
    const y = height
    quad([x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1],[0,-1,0],ink,steel)
    if (tunnel) {
      for (const f of [.15, .5, .85]) {
        if (x1-x0 > z1-z0) box(x0 + f*4, y-.08,z0+.1, .12,.075,3,cream,lamp)
        else box(x0+.1, y-.08,z0 + f*4,3,.075,.12,cream,lamp)
      }
      return
    }
    for (let x = x0+1; x < x1-1; x += 2) {
      box(x,y-.07,z0+1, 1.9,.05,10,0xeaffff,glass)
      box(x-.10,y-.34,z0+.3,.15,.32,11.4,0x646c70,steel)
    }
    for (let z = z0+1; z <= z1-1; z += 2.5) {
      box(x0+.3,y-.21,z,11.4,.11,.08,iron,steel)
    }
  }

  function floor({ x0, x1, z0, z1 }, i) {
    quad([x0,0,z1],[x1,0,z1],[x1,0,z0],[x0,0,z0],[0,1,0],floors[i],deck)
    function stripe(x, z, w, d, color) {
      quad([x,.004,z+d],[x+w,.004,z+d],[x+w,.004,z],[x,.004,z],[0,1,0],color)
    }
    for (const side of [-1,1]) {
      const lane = 1.1*side
      if (i <= 2) {
        const start = i === 2 ? -6 + lane : z0
        stripe(lane, start, .065, z1-start, cream)
      }
      if (i >= 2) {
        const start = i === 2 ? lane + .065 : x0
        stripe(start, -6+lane, x1-start, .065, cream)
      }
    }
    if (i === 1 || i === 3) {
      for (let j = 0; j < 14; j++) {
        const d = j*.28 + .11
        if (i === 1) stripe(-.17,z0+d,.34,.085,cyan)
        else stripe(x0+d,-6.17,.085,.34,cyan)
      }
    }
  }

  // A wall-mounted brass orrery is the visual destination beyond passage 2.
  function observatory() {
    const { pt, n, panel } = wall('x', 22, -1, -6)
    panel(0, .35, 7.4, 5.7, .01, accents[4], plaster)
    function arc(radius, thickness, color, d, start = 0, end = 2*Math.PI) {
      const steps = Math.ceil(12 * (end-start))
      const p = (r,a) => pt(r * Math.cos(a), 3.2+r * Math.sin(a), d)
      for (let j = 0; j < steps; j++) {
        const a = start + j * (end-start) / steps, b = a + (end-start)/steps
        quad(p(radius,a),p(radius,b),p(radius-thickness,b),p(radius-thickness,a),n,color,lamp)
      }
    }
    arc(2.42,.022,0xd39850,.04)
    arc(2.2,.087,0xffd88b,.07,-.32,4.21)
    arc(1.71,.025,0xd9e8ff,.06)
    arc(1.25,.04,0xfff0a8,.06,2.4,7)
    arc(.83,.83,0xffc767,.09)
    for (let i=0; i<48; i++) arc(2.61,i%4 ? .07 : .16,cream,.08,i*Math.PI/24,i*Math.PI/24+.009)
    for (const [u, y] of [[-1.71,3.2],[1.41,4.82],[0,1.97]]) {
      panel(u,y-.09,.18,.18,.10,cream,lamp)
    }
  }

  const ranges = cells.map((cell, i) => {
    const first = vertices.length / 12
    floor(cell, i)
    skylight(cell, i % 2)
    for (const face of walls[i]) surround(i, face)
    if (i === 0) {
      doorway(0, 0, 1)
      const rear = wall('z', 16, -1, 0)
      rear.panel(0, .35, 7.4, 5.7, .014, accents[0], plaster)
      rear.panel(0, .97, 4.12, 4.12, .02, cream, print, 0)
    } else if (i === 2) {
      doorway(2, 1, 0)
      doorway(2, 2, 2)
      const gallery = wall('z', -12, 1, 0)
      gallery.panel(0, .35, 7.4, 5.7, .014, accents[2], plaster)
      gallery.panel(-1.35, 1.04, 4, 4, .024, cream, print, 1)
      gallery.chevrons(1.8, 2, 1, cream)
      const back = wall('x', -6, 1, -6)
      back.panel(0, .35, 7.4, 5.7, .014, accents[2], plaster)
      back.panel(1.35, 1.04, 4, 4, .024, cream, print, 1)
      back.chevrons(-1.8, 2, -1, cream)
    } else if (i === 4) {
      doorway(4, 3, 1)
      observatory()
    }
    return { first, count: vertices.length / 12 - first }
  })
  return { mesh: new Float32Array(vertices), ranges }
}
