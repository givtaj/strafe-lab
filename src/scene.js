import { solids, gates, opening, gateSolids, gateRoute } from './course.js'

const stone = 1, deck = 2, metal = 3, light = 4, gate = 5, print = 8, sky = 9, secondTurn = 10
const iron = 0x2a3943, trim = 0x53626a, rust = 0xe0582d, white = 0xfff6dc
const surfaces = {
  stone: [0xdad7c8, stone], clay: [rust, stone], deck: [0x93a2a4, deck],
  iron: [iron, metal], barrier: [0x3c5059, metal],
}

// Shared interleaved geometry builder for both courses.
export function createMesh(atlasRows = 4) {
  const vertices = []
  function quad(a, b, c, d, normal, color, kind = 0, tile = 0, rows = 1) {
    const tint = [(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255]
    function emit(point, u, v) {
      vertices.push(...point, ...normal, ...tint, kind, u, (tile + v * rows) / atlasRows)
    }
    emit(a, 0, 1)
    emit(b, 1, 1)
    emit(c, 1, 0)
    emit(a, 0, 1)
    emit(c, 1, 0)
    emit(d, 0, 0)
  }

  function panel(x, y, z, width, height, color, kind, tile) {
    quad([x,y,z], [x+width,y,z], [x+width,y+height,z], [x,y+height,z], [0,0,1], color, kind, tile)
  }
  function box(x, y, z, w, h, d, color, kind = 0) {
    const X = x+w, Y = y+h, Z = z+d
    panel(x,y,Z,w,h,color,kind)
    quad([X,y,z], [x,y,z], [x,Y,z], [X,Y,z], [0,0,-1], color, kind)
    quad([X,y,Z], [X,y,z], [X,Y,z], [X,Y,Z], [1,0,0], color, kind)
    quad([x,y,z], [x,y,Z], [x,Y,Z], [x,Y,z], [-1,0,0], color, kind)
    quad([x,Y,Z], [X,Y,Z], [X,Y,z], [x,Y,z], [0,1,0], color, kind)
    quad([x,y,z], [X,y,z], [X,y,Z], [x,y,Z], [0,-1,0], color, kind)
  }
  function paint(x, z, w, d, color, kind = 0) {
    quad([x,.008,z+d], [x+w,.008,z+d], [x+w,.008,z], [x,.008,z], [0,1,0], color, kind)
  }
  return { vertices, quad, panel, box, paint }
}

// Separate from the opaque scene and shadow bake. Material 11 + gate index
// identifies an inspectable sensor, independent of the lamp materials.
export function buildTriggers() {
  const { vertices, box } = createMesh(1)
  for (const [i, { trigger: { min, max } }] of gates.entries()) {
    const [x,y,z] = min
    box(x, y, z, max[0]-x, max[1]-y, max[2]-z, white, 11+i)
  }
  return new Float32Array(vertices)
}

// Everything is static. Bake the triangles once and change the gate lights by uniform.
export function buildScene(world = solids) {
  const { vertices, quad, panel, box, paint } = createMesh()
  for (const { min:[x,y,z], max:[X,Y,Z], material } of world) {
    const w = X-x, d = Z-z
    box(x, y, z, w, Y-y, d, ...surfaces[material])
    if (material === 'barrier') {
      box(x-.01, Y-.15, z-.01, w+.02, .16, d+.02, rust)
      for (let i=x+.15; i < X-.5; i+=.66) {
        quad([i,.08,Z+.02],[i+.22,.08,Z+.02],[i+.48,Y-.16,Z+.02],
          [i+.26,Y-.16,Z+.02],[0,0,1],white)
      }
    }
    if (material === 'stone' || material === 'clay') {
      // Base course, coping and flashing
      for (const [height, thickness, color] of [[.01,.34,iron],[.39,.06,trim],[Y-.2,.22,iron]]) {
        box(x-.035, height, z-.035, w+.07, thickness, d+.07, color, metal)
      }
      // Roof rails above playable height
      box(x, Y+.55, Z-.12, w, .055, .05, iron)
      for (let i=x; i<X; i+=1.3) box(i, Y, Z-.12, .05, .6, .05, iron)
    }
  }

  gates.forEach(({x, z}, i) => {
    const kind = gate+i
    for (const side of [-1,1]) {
      const centre = x + side*(opening+.24)
      box(centre-.17, .13, z-.45, .34, 3.49, .9, trim, metal)
      box(centre-.08, .25, z-.47, .16, 3.23, .94, white, kind)
      box(centre-.25, .02, z-.48, .5, .47, .96, iron, metal)
      // Visible from inside the portal too
      box(centre-side*.24-.02, .5, z-.4, .04, 3.2, .8, white, kind)
      paint(x+side*2.15-.06, z+.02, .12, 4.6, white)
      for (let j=0; j<9; j++) paint(x+side*2.37-.1, z+j*.54, .2, .12, white)
    }
    box(x-2.7, 3.81, z-.46, 5.4, .2, .92, white, kind)
    box(x-.75, 3.52, z-.5, 1.5, .99, 1, iron)
    panel(x-.65, 3.59, z+.51, 1.3, .86, white, print, i)
    paint(x-2.4, z-.11, 4.8, .22, white, kind)
    for (let j=0; j<3; j++) {
      const v = z + 1.3 + j*1.35
      for (const side of [-1,1]) {
        quad([x,.012,v],[x+side*.96,.012,v+.69],[x+side*.96,.012,v+1.04],
          [x,.012,v+.35],[0,1,0],white,kind)
      }
    }
  })

  // Lane paint and wayfinding
  if (world === gateSolids) {
    for (let i=1; i<gateRoute.length; i++) {
      const [x,z] = gateRoute[i-1], [X,Z] = gateRoute[i]
      const steps = Math.ceil(Math.hypot(X-x,Z-z) / .77)
      for (let j=0; j<steps; j++) {
        const u = x + (X-x)*(j+.5)/steps, v = z + (Z-z)*(j+.5)/steps
        if (gates.some(g => Math.abs(u-g.x) < 1 && v >= g.z-.55 && v <= g.z+5.4)) continue
        const w = x === X ? .12 : .42, d = x === X ? .42 : .12
        paint(u-w/2, v-d/2, w, d, 0xffe7ac, light)
      }
    }
  }
  for (let s of [-1,1]) {
    paint(s*3.4, 3.3, .08, 10.5, white)
    paint(s*3.4+.14, 3.3, .035, 10.5, white)
    for (let z=4; z<14; z++) paint(s*3.4+.25, z, .32, .07, white)
  }
  panel(-9.27, 1.29, 1.22, 3.74, 3.06, iron, print, 0)
  panel(-10.93, 1, -15.98, 3.1, 2.95, white, print, 1)
  panel(-5.95, 1.1, -26.98, 4.4, 3.88, white, print, 2)
  panel(4.96, 1.54, 1.02, 4.6, 1.77, white, print, 3)
  panel(-3.2, 1.53, -36.98, 6.4, 2.5, iron, print, 3)
  for (let x of [-10.45,-10.05,-5.24]) box(x,0,1.21,.16,6.17,.03,rust)
  for (let z of [-5,-18,-29,6]) {
    for (let x of [-11,10.89]) box(x,.4,z,.11,4.4,.15,iron)
  }

  // Face the runner as they approach each change of direction.
  for (const [x, z, direction] of [[.4,-6.47,-1], [-5,-19.97,1]]) {
    for (const offset of [-.9,0,.9]) {
      const centre = x + offset
      for (const dy of [-.76,.76]) {
        const y = 1.48
        quad([centre+.5*direction,y,z], [centre-.12*direction,y+dy,z],
          [centre-.55*direction,y+dy,z], [centre+.07*direction,y,z], [0,0,1], rust, direction > 0 ? secondTurn : 0)
      }
    }
  }

  // Observation booth, service ducts, masts and hanging utility lines
  box(5.3,4.5,-6,5.7,2.1,5,0xf5ebd6,stone)
  box(5.24,5.1,-6.04,5.82,.97,5.09,0x1e424c,metal)
  for (let x=5.5; x<11; x+=1.12) box(x,5.1,-1,.075,1,.1,iron)
  box(5.08,6.5,-6.1,6.2,.2,5.5,iron)
  for (let i=0; i<5; i++) box(-9,5.28+i*.115,1.22,2.8,.07,.07,iron)
  for (const [x,y,z] of [[-6,6.4,0],[8,6.7,-3],[-9,4.4,-20],[2,7,-38]]) {
    box(x,y,z,.09,4.6,.09,iron)
    box(x-.55,y+3.1,z,1.18,.08,.08,iron)
    box(x-.02,y+4.6,z-.02,.13,.16,.13,0xff7840,light)
    box(x+.81,y,z,.06,2.38,.06,iron)
  }
  for (let h of [0,.28]) {
    const cable = t => [-6+14*t, 9.4+h+.3*t-7*t*(1-t), -3*t]
    for (let j=0; j<30; j++) {
      const a = cable(j/30), b = cable((j+1)/30)
      quad(a,b,[b[0],b[1]+.036,b[2]],[a[0],a[1]+.036,a[2]],[0,0,1],iron)
    }
  }
  // Sun-baked stacks outside the perimeter. Their silhouettes use a fixed seed.
  let seed = 41
  const rand = () => (seed = seed*16807 % 2147483647) / 2147483647
  for (let i=0; i<55; i++) {
    const angle = i*2.4, radius = 44+rand()*35
    const x = Math.sin(angle)*radius, z = -12 + Math.cos(angle)*radius
    const w = 3+rand()*9, h = 8+rand()*21
    box(x, -2, z, w, h, w, 0xc07b58, stone)
    box(x-.4, h-4, z-.4, w+.8, .8, w+.8, 0xe19967)
    box(x+w*.16,h-2,z+w*.15,w*.7,rand()*3,w*.7,0xf5c080)
  }
  box(-8, -2, -48, 7, 24, 6, 0xb5664c, stone)
  box(-7.3, 22, -47, 5, 1.2, 4, 0xe8a977)
  box(-4, 23, -46, .22, 6.4, .22, iron)
  box(-110,-80,-110,220,190,220,0xffffff,sky)
  return new Float32Array(vertices)
}

// A small monochrome atlas for the in-world stencils, drawn from system type.
export function stencilAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  for (let i=0; i<3; i++) {
    ctx.font = '900 320px Helvetica, Arial, sans-serif'
    ctx.save()
    ctx.translate(512, i*256+240)
    ctx.scale(2.1,1)
    ctx.fillText('0' + (i+1),0,0)
    ctx.restore()
  }
  ctx.font = '900 italic 172px Helvetica, Arial, sans-serif'
  ctx.fillText('SUNWELL', 512, 941)
  ctx.font = 'bold 42px monospace'
  ctx.fillText('T E S T   F A C I L I T Y    /    0 1',512,1001)
  return canvas
}
