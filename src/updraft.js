import { updraft } from './course.js'
import { createMesh } from './scene.js'
import { fragment } from './updraft-light.js'

const ink = 0x101626, alloy = 0x4e5872, slate = 0x303952, shell = 0x9ca8c6
const glow = 4, cyan = 0x67edff, amber = 0xffac52, rose = 0xff5d7e, frost = 0xfff5df
const levels = { floor: 0x555f7c, span: 0x70829f, crown: 0x98799a, step: 0x697b94 }

// Material 8 samples one row of this local sign atlas. No image downloads.
function atlas() {
  const page = document.createElement('canvas')
  page.width = 1024
  page.height = 2048
  const c = page.getContext('2d')
  c.textAlign = 'center'
  c.fillStyle = 'white'
  const signs = ['01  /  SPAN','02  /  EAST','03  /  WEST','UPDRAFT','LIFT','JUMP','RETURN','LOWER']
  for (const [i,text] of signs.entries()) {
    c.font = '900 italic 196px Arial, sans-serif'
    c.save()
    c.translate(512, i*256+198)
    c.scale(950/c.measureText(text).width,1)
    c.fillText(text,0,0)
    c.restore()
  }
  return page
}

function scene() {
  const { vertices, box, quad, panel } = createMesh(8)
  const tile = (x,y,z,w,d,color,kind=0,sign=0) =>
    quad([x,y,z+d],[x+w,y,z+d],[x+w,y,z],[x,y,z],[0,1,0],color,kind,sign,kind===8 ? 1 : 8)
  function edge(x,y,z,X,Z,width,color,kind) {
    const w = X-x, d = Z-z
    for (const a of [x,X]) box(a-.018,y,z,.036,width,d,color,kind)
    for (const b of [z,Z]) box(x,y,b-.018,w,width,.036,color,kind)
  }
  // Metal collars follow the collision boxes. Light reveals which decks
  // are connected and where a runner can actually drop between them.
  for (const { material, min:[x,y,z], max:[X,Y,Z] } of updraft.solids) {
    const w = X-x, d = Z-z, h = Y-y
    if (material === 'wall' || material === 'pillar') {
      box(x,y,z,w,h,d,material==='pillar' ? slate : 0x414762,1)
      for (const [bottom,height,color] of [[0,.23,ink],[.26,.08,alloy],[h-.31,.29,ink]]) {
        edge(x,bottom,z,X,Z,height,color,3)
      }
      if (material === 'pillar') {
        edge(x,.39,z,X,Z,.035,amber,glow)
        for (const a of [x+.13,X-.23]) {
          box(a,.58,z-.02,.1,h-.99,d+.04,ink,3)
          box(a+.018,.78,z-.028,.064,h-1.42,d+.056,0xff8840,glow)
        }
      }
      continue
    }
    const crown = material === 'crown', color = crown ? 0xf788b1 : cyan
    box(x,y,z,w,h,d,levels[material],2)
    if (material === 'floor') continue
    edge(x,Y-.24,z,X,Z,.235,ink,3)
    edge(x,Y-.16,z,X,Z,.059,color,glow)
    edge(x,y+.012,z,X,Z,.09,alloy,3)
    for (let a=x+.11; a<X-.28; a+=1.2) {
      box(a,Y-.23,Z+.018,.14,.22,.036,alloy,3)
    }
    for (const b of [z+.08,Z-.14]) tile(x+.05,Y+.008,b,w-.1,.06,color,glow)
    for (const a of [x+.08,X-.14]) tile(a,Y+.008,z+.08,.06,d-.16,color,glow)
    if (material === 'step') continue
    for (let a=x+.3; a<X-.3; a+=2.2) {
      box(a,y-.028,z+.12,.13,.03,d-.24,ink)
      box(a+.02,y-.032,z+.54,.08,.008,d-1.08,0xffc478,glow)
    }
  }

  // Recessed floor markings and launch strips. Their painted extent ends
  // precisely at the lip where support stops.
  for (const s of [-1,1]) {
    tile(s*2.35-.055,.01,4.2,.11,9.8,alloy)
    tile(s*2.15-.022,.01,4.2,.044,9.8,cyan,glow)
    for (let z=4.5; z<14; z+=.58) tile(s*2.52-.11,.012,z,.22,.09,shell)
    for (let x=2.65; x<5.9; x+=.82) {
      const centre=s*x
      for (const j of [-1,1]) {
        quad([centre+.28*s,3.616,-.75],[centre-.04*s,3.616,-.75+.54*j],
          [centre-.27*s,3.616,-.75+.54*j],[centre+.05*s,3.616,-.75],[0,1,0],cyan,s>0 ? 6 : 7)
      }
    }
    for (let z=-13; z<13; z+=2) {
      tile(9*s-.05,.009,z,.1,1.35,0xd18e62)
      tile(8.7*s-.04,.009,z,.08,.23,0xffc265,glow)
    }
  }
  for (const x of [-.26,.14]) tile(x,7.218,-13.96,.1,7.12,frost,glow)
  for (const x of [-4.26,-1.15]) {
    for (let z=-13.92; z<-7.02; z+=.42) {
      quad([x,7.216,z],[x+.28,7.216,z+.14],[x+.28,7.216,z+.34],[x,7.216,z+.2],
        [0,1,0],amber,glow)
    }
  }
  tile(.5,7.213,-10.7,2.4,1.1,frost,8,5)

  // The number panels are flush with the front edge of the destination.
  for (const [i,g] of updraft.gates.entries()) {
    const front = i ? -6.8 : 1.8, width = i ? 4.55 : 3.78
    box(g.x-width/2,g.y-.59,front+.02,width,.57,.047,ink)
    panel(g.x-width/2+.24,g.y-.586,front+.07,width-.48,.57,frost,8,i)
    tile(g.x-1.65,g.y+.02,g.z-1.65,3.3,3.3,frost,18+i)
    // An open wire outline and luminous diamonds are light, never ledges.
    const { min, max } = g.trigger
    for (const a of [min[0],max[0]]) {
      for (const b of [min[2],max[2]]) {
        tile(a+(a===min[0]?0:-.5),g.y+.012,b,.5,.055,frost,5+i)
        tile(a,g.y+.012,b+(b===min[2]?0:-.5),.055,.5,frost,5+i)
      }
    }
  }
  for (const p of updraft.pads) {
    const r = p.radius, x = p.x, z = p.z
    const yaw = Math.atan2(p.targetX-x,z-p.targetZ)
    const corner = (a,b) => [x+r*(a*Math.cos(yaw)-b*Math.sin(yaw)),p.y+.025,
      z+r*(a*Math.sin(yaw)+b*Math.cos(yaw))]
    quad(corner(-1,1),corner(1,1),corner(1,-1),corner(-1,-1),[0,1,0],cyan,16,0,8)
    if (p.name === 'Span') tile(x-.81,p.y+.012,z+r+.14,1.62,.49,cyan,8,4)
    if (p.name === 'Return') tile(x-1.28,p.y+.012,z-r-.76,2.56,.62,cyan,8,6)
  }

  // Perimeter service bays. Keep pillars and their seams tight to the
  // walls, leaving the full interior navigable at every height.
  for (const sign of [-1,1]) {
    const x = sign*13.97
    for (let z=-14; z<14; z+=4) {
      box(x-.036,0,z,.072,15,.37,ink,3)
      box(x-.056,0,z+.065,.112,15,.09,alloy,3)
      for (let y=1; y<14; y+=3.8) {
        box(x-.04,y,z+.48,.08,2.64,3.28,slate,3)
        box(x-.049,y+.08,z+.56,.098,2.22,3.1,ink,3)
        for (let k=0; k<7; k++) {
          box(x-.052,y+.17+.29*k,z+.62,.104,.104,3,alloy,3)
        }
        box(x-.066,y+2.42,z+.62,.132,.095,3,sign<0 ? 0xff7388 : cyan,glow)
      }
    }
    for (const z of [-13.98,13.98]) {
      for (const a of [4.65,9.15,13.18]) {
        const col = a*sign
        box(col-.38,0,z-.045,.76,15,.09,ink,3)
        box(col-.22,.34,z-.071,.44,14.57,.142,alloy,3)
        for (let k=0; k<13; k++) {
          box(col-.09,.63+1.1*k,z-.08,.18,.91,.16,sign<0 ? rose : cyan,glow)
        }
      }
    }
    for (const y of [2.4,6.1,10.6,14.65]) {
      box(-14,y,sign*13.98-.07,28,.26,.14,ink,3)
      box(-14,y+.14,sign*13.98-.081,28,.04,.162,shell,3)
    }
    for (const x of [-7,7]) {
      box(x-1.38,7.5,sign*13.87-.02,2.76,6.47,.04,ink,3)
      for (let j=0; j<5; j++) {
        const h=3.45-.51*Math.abs(j-2)
        box(x+(j-2)*.37-.1,13.1-h,sign*13.83-.012,.2,h,.024,x<0 ? rose : cyan,glow)
      }
    }
    // A row of beacons on the far side of the solid parapet.
    for (const x of [-12,-6,6,12]) {
      box(x-.3,14.93,sign*14.64-.32,.6,3.1,.64,ink,3)
      box(x-.12,18,sign*14.64-.12,.24,1.2,.24,amber,glow)
    }
  }

  // Circular generator, mounted on the north wall. Its radial fins,
  // enamel bands and individual teeth give depth even seen from the side.
  const hub = 10.77
  function arc(r, R, z, from, to, color, kind) {
    const point = (angle,r) => [r*Math.cos(angle),hub+r*Math.sin(angle),z]
    quad(point(from,r),point(from,R),point(to,R),point(to,r),[0,0,1],color,kind)
  }
  const tau = 2*Math.PI
  for (let i=0; i<96; i++) {
    const a=tau*i/96, b=tau*(i+1)/96
    arc(3.12,4.12,-13.83,a,b,i%2 ? alloy : slate,3)
    arc(3.56,3.91,-13.79,a,b,ink,3)
    arc(3.18,3.26,-13.73,a,b,amber,glow)
    arc(3.38,3.48,-13.72,a,b,ink,3)
    if (i%2===0) arc(3.61,3.87,-13.72,a,b,i%8 ? shell : frost,glow)
    if (i%8===0) arc(3.98,4.34,-13.75,a,b,amber,glow)
  }
  quad([-3.18,hub-3.18,-13.8],[3.18,hub-3.18,-13.8],[3.18,hub+3.18,-13.8],[-3.18,hub+3.18,-13.8],
    [0,0,1],amber,17,0,8)
  // Two stripes continue the take-off mark up the wall for a player
  // strafing along the top deck with their eyes on the generator.
  for (const x of [-.26,.14]) box(x,7.19,-13.61,.10,2.77,.022,frost,glow)
  panel(-2.2,3.79,-13.84,4.4,1.39,shell,8,7)
  for (const s of [-1,1]) {
    for (let i=0; i<3; i++) {
      const x = s*(2.63+i*.5)
      for (const dy of [-.58,.58]) {
        quad([x+.41*s,4.48,-13.8],[x+.07*s,4.48+dy,-13.8],
          [x-.23*s,4.48+dy,-13.8],[x+.11*s,4.48,-13.8],[0,0,1],cyan,s>0 ? 6 : 7)
      }
    }
  }
  const back = (x,y,w,h,tile) =>
    quad([x+w,y,13.84],[x,y,13.84],[x,y+h,13.84],[x+w,y+h,13.84],[0,0,-1],frost,8,tile)
  back(-4.05,7.2,8.1,2.18,3)
  for (const [x,i] of [[-7,2],[7,1]]) {
    panel(x-1.57,8.2,-13.79,3.14,.91,frost,8,i)
  }
  box(-100,-40,-100,200,138,200,0xffffff,9)
  return new Float32Array(vertices)
}

export const updraftStyle = { scene, atlas, fragment }
