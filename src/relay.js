import { relay } from './course.js'
import { createMesh } from './scene.js'
import { fragment } from './updraft-light.js'

const navy = 0x141b31, steel = 0x505973, alloy = 0x97a4bd, ivory = 0xfff4ce
const cold = 0x48ecff, warm = 0xff8041, gold = 0xffce53
const glow = 4

function atlas() {
  const page = document.createElement('canvas')
  page.width = page.height = 1024
  const ctx = page.getContext('2d')
  ctx.textAlign = 'center'
  ctx.font = 'italic 900 184px Arial, sans-serif'
  ctx.fillStyle = 'white'
  for (const [i,text] of ['RELAY','01','02','LIFT'].entries()) {
    ctx.save()
    ctx.translate(512,i*256+194)
    ctx.scale(936/ctx.measureText(text).width,1)
    ctx.fillText(text,0,0)
    ctx.restore()
  }
  return page
}

function scene() {
  const { vertices, box, paint, quad } = createMesh()
  const top = [0,1,0]
  function stripe(x,y,z,w,d,color,height=.055) {
    box(x-.018,y,z-.018,w+.036,height,d+.036,color,glow)
  }
  // An inset spine on each solid and bright service bands give the four
  // occluders a distinct silhouette from any side.
  for (const { material, min:[x,y,z], max:[X,Y,Z] } of relay.solids) {
    const w = X-x, d = Z-z
    const light = z < -1.9 ? cold : warm
    if (material === 'floor') {
      box(x,y,z,w,Y-y,d,0x596887,2)
      continue
    }
    const wall = material === 'wall', tower = material === 'tower'
    const tint = wall ? 0x394361 : tower ? (z<0 ? 0x1d8199 : 0xb44e3f) : steel
    box(x,y,z,w,Y-y,d,tint,1)
    for (const a of [.035,Y-.29]) box(x-.03,a,z-.03,w+.06,.24,d+.06,navy,3)
    stripe(x,Y-.103,z,w,d,wall ? ivory : tower ? light : gold)
    stripe(x,.26,z,w,d,wall ? steel : tower ? light : ivory,.038)
    if (tower) {
      for (const a of [x+.12,X-.28]) {
        box(a,.31,z-.024,.16,2.7,d+.048,navy,3)
        box(a+.053,.62,z-.03,.055,2.26,d+.06,light,glow)
      }
      for (const a of [z+.12,Z-.28]) box(x-.027,.32,a,w+.054,2.64,.16,navy,3)
      stripe(x,2.67,z,w,d,ivory,.043)
      stripe(x,2.55,z,w,d,ivory,.025)
      for (let i=0; i<5; i++) {
        box(x+.46+i*.37,.55,z-.021,.16,.28,d+.042,navy)
        box(x-.021,.55,z+.46+i*.37,w+.042,.28,.16,navy)
      }
    }
  }

  for (const side of [-1,1]) {
    const z = side*12.92, col = side < 0 ? cold : warm
    function sign(cx, height, w, h, tile, color) {
      const a = cx+side*w/2, b = cx-side*w/2
      quad([a,height,z],[b,height,z],[b,height+h,z],[a,height+h,z],[0,0,-side],color,8,tile)
    }
    box(-4,1.96,z-.042,8,3.8,.084,navy,3)
    // Mount the cut-out signs just in front of their back plates.
    const inset = z-side*.065
    quad([side*3.35,2.85,inset],[-side*3.35,2.85,inset],
      [-side*3.35,5.08,inset],[side*3.35,5.08,inset],[0,0,-side],ivory,8,0)
    for (const end of [-1,1]) {
      sign(end*9,2,2.4,2.8,side < 0 ? 2 : 1,col)
      sign(end*12.8,.69,2,.75,3,ivory)
      for (const x of [4.23,4.52,4.81,10.8,14.4]) {
        box(x*end-.083,.3,z-.064,.166,5.55,.128,navy)
        box(x*end-.034,1.03,z-.075,.068,4.45,.15,col,glow)
      }
      for (let i=0; i<8; i++) {
        const a = end*(5.6+i*.18)
        box(a,1,z-.055,.095,4.5,.11,steel,3)
      }
      // Fine track marks keep the cross-lanes legible at running speed.
      for (let j=0; j<16; j++) {
        paint(3.21*end,side*(3.25+j*.52),.14,.28,col)
        paint(end*(3.25+j*.52),3.21*side,.28,.14,ivory)
      }
      for (const h of [1.2,2.65,4.72,5.3]) {
        box(14.92*end-.04,h,1.2*side-5,.08,.063,10,col,glow)
      }
    }
    for (const a of [2.26,5.36]) box(-3.43,a,z-.051,6.86,.066,.102,col,glow)
    for (let j=0; j<10; j++) {
      const x = side*14.9, a = -12.15+2.6*j
      box(x-.06,.24,a,.12,5.84,.38,navy)
      box(x-.08,4.15,a+.145,.16,1.29,.09,gold,glow)
    }
    for (const x of [2.25,8.35]) {
      paint(x*side-.025,-12,.05,24,alloy)
      paint(-11,side*x-.025,22,.05,alloy)
    }
  }
  for (const { x,z,radius:r } of relay.pads) {
    quad([x-r,.025,z+r],[x+r,.025,z+r],[x+r,.025,z-r],[x-r,.025,z-r],top,ivory,16,0,4)
  }
  for (let i=0; i<96; i++) {
    const point = (j,r) => [r*Math.cos(j*Math.PI/48),.013,r*Math.sin(j*Math.PI/48)]
    for (const r of [3.04,3.38,7.86]) {
      if (r === 3.38 && i%4 === 3) continue
      const outer = r+(r === 3.38 ? .14 : .033)
      quad(point(i,r),point(i+1,r),point(i+1,outer),point(i,outer),top,r === 3.38 ? gold : ivory)
    }
  }
  for (let i=-1; i<=1; i++) {
    const x = i*.77
    quad([x-.57,.86,.92],[x-.12,.86,.92],[x+.57,.86,-.92],[x+.12,.86,-.92],top,gold,glow)
  }
  // Skyline entirely outside the collision shell.
  for (let i=0; i<40; i++) {
    const angle = i*Math.PI/20, r = 30+(i*11%18), h = 6+(i*17%14)
    const x = Math.cos(angle)*r, z = Math.sin(angle)*r
    box(x-2,-2,z-2,4,h+2,4,0x303454,1)
    box(x-1.6,h,z-1.6,3.2,.56,3.2,navy)
    for (let j=1; j<=3; j++) stripe(x-2,h-.8*j,z-2,4,4,j === 1 ? warm : steel,.103)
    if (i%2) {
      box(x,h,z,.1,2.7,.1,navy)
      box(x-.04,h+2.7,z-.04,.18,.18,.18,0xff6147,glow)
    }
  }
  box(-100,-40,-100,200,138,200,ivory,9)
  return new Float32Array(vertices)
}

export const relayStyle = { scene, atlas, fragment, rooftop:true }
