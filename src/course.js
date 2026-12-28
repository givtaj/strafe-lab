export const spawn = { x: 0, y: 0, z: 10 }
export const opening = 2.4 // Half width
const postDepth = .43, lintel = 3.7

// The sensor occupies the empty opening. Only the surrounding frame is solid.
function gate(id, x, z) {
  const trigger = {
    min: [x - opening, 0, z - postDepth],
    max: [x + opening, lintel, z + postDepth],
  }
  return { id, x, z, trigger }
}
export const gates = [
  gate('gate-01', 0, 0),
  gate('gate-02', -5, -14),
  gate('gate-03', 4, -30),
]

// Shared source for rendering and collision. The first six numbers are opposite corners.
export const solids = []
function block(x0, y0, z0, x1, y1, z1, material = 'stone') {
  solids.push({ min: [x0, y0, z0], max: [x1, y1, z1], material })
}

// Sunwell, an open-air test yard.
block(-12, -1, -39, 12, 0, 16, 'deck')
block(-13, 0, -39, -11, 5, 16)
block(11, 0, -39, 13, 5, 16)
block(-11, 0, 14, 11, 6, 16)
block(-11, 0, -39, 11, 7, -37)

block(-11, 0, -3, -4.7, 6.4, 1.2)
block(4.5, 0, -7, 11, 4.5, 1, 'clay')
block(-2.2, 0, -12, 3, 3.2, -6.5)
block(-11, 0, -8.7, -2.2, 0.62, -8, 'barrier')
block(-11, 0, -22, -7.7, 4.4, -16, 'clay')
block(-7.7, 0, -24, -2.8, 2.5, -20)
block(2, 0, -20, 11, 5.2, -15)
block(-1.5, 0, -23.6, 7.8, 0.74, -22.8, 'barrier')
block(-6, 0, -34, -1.5, 6.7, -27, 'clay')
block(7.5, 0, -33, 11, 3.8, -27)

for (const { x, z } of gates) {
  for (const sign of [-1, 1]) {
    const mid = x + sign * (opening + 0.24)
    block(mid - 0.24, 0, z - postDepth, mid + 0.24, lintel, z + postDepth, 'iron')
  }
  block(x - 2.88, lintel, z - postDepth, x + 2.88, 4.16, z + postDepth, 'iron')
}

// The three M4 rules share a walkable Sunwell. Keep the jumps on the
// original time trial, so learning the sensors never requires a hurdle.
export const gateSolids = solids.filter(box => box.material !== 'barrier')
// Floor dashes between the chevrons. The mini-map uses these same turns.
export const gateRoute = [
  [0, 10], [0, -3.4], [-5, -3.4], [-5, -17],
  [0, -17], [0, -24.4], [4, -24.4], [4, -31.5],
]

// Two equal starts in the gate course. The bot's shortcut is a routing
// rule between the outer pickups. The lane always stays open to people.
export const starts = [{ ...spawn, x: -.5 }, { ...spawn, x: .5 }]
export const drillPads = [{ x: 0, y: 0, z: 4.5 }, { x: 0, y: 0, z: 5.3 }]
export const pickups = [
  { name: 'West', x: -2.7, y: 0, z: 2.8 },
  { name: 'East', x: 2.7, y: 0, z: 2.8 },
  { name: 'Arch', x: 0, y: 0, z: -2.6 },
]

// Updraft. The lower concourse runs underneath both upper levels. The
// interruption in the north balcony is a real drop, with two recovery pads.
const hall = []
function slab(material, x, y, z, X, Y, Z) {
  hall.push({ min: [x,y,z], max: [X,Y,Z], material })
}
slab('floor', -14,-1,-14, 14,0,14)
slab('wall', -15,0,-15, -14,15,15)
slab('wall', 14,0,-15, 15,15,15)
slab('wall', -14,0,-15, 14,15,-14)
slab('wall', -14,0,14, 14,15,15)
slab('span', -14,2.95,-3, 14,3.6,1.8)
slab('crown', -14,6.45,-14, -3.9,7.2,-6.8)
slab('crown', -1.2,6.45,-14, 14,7.2,-6.8)
for (const side of [-1,1]) {
  const support = (x, z, radius, top) =>
    slab('pillar',side*x-radius,0,z-radius, side*x+radius,top,z+radius)
  support(4.65,-.65,.78,2.95)
  support(12.4,-.65,1.05,2.95)
  support(5.5,-11.8,1.25,6.45)
  support(11.9,-9.6,.9,6.45)
  // The three steps and the span can be climbed with ordinary jumps.
  for (let i=0; i<3; i++) {
    const z = 1.8 + (2-i)*2.65
    slab('step',side*11.9-2.1,0,z, side*11.9+2.1,(i+1)*.9,z+2.65)
  }
}

function beacon(id, name, x, y, z, w, d) {
  return { id, name, x, y, z, grounded: true,
    trigger: { min: [x-w,y-.01,z-d], max: [x+w,y+.01,z+d] } }
}

// Each pad targets the feet at the end of a flight, in simulation ticks.
function pad(name, x, y, z, radius, targetX, targetZ) {
  return { name, x, y, z, radius, targetX, targetZ, rise: 3.6, ticks: 132 }
}

export const updraft = {
  id: 'updraft', name: 'Updraft', solids: hall,
  starts: [-.5,.5].map(x => ({ x, y: 0, z: 12.5 })),
  drillPads: [3.3,4.2].map(z => ({ x: 0, y: 0, z })),
  gates: [
    beacon('span', 'Span', 0,3.6,-.5, 2.2,2),
    beacon('east', 'East', 8,7.2,-9.9, 3.6,2.85),
    beacon('west', 'West', -8,7.2,-9.9, 2.4,2.85),
  ],
  pads: [
    pad('Span', 0,0,7.1,1.65, 0,.3),
    pad('East', 8,3.6,-.75,1.72, 8,-9.25),
    pad('West', -8,3.6,-.75,1.72, -8,-9.25),
    pad('Return', 8,0,-5.15,1.09, 4,-1.85),
    pad('Return', -8,0,-5.15,1.09, -4,-1.85),
  ],
  pickups: [
    { name: 'West', x: -5.7, y: 0, z: 4.6 },
    { name: 'East', x: 5.7, y: 0, z: 4.6 },
    { name: 'Launch', x: 0, y: 0, z: 7.1 },
  ],
}

// Switchback. Each convex space has its own draw range. The two short
// passages are cells too, so both faces of each doorway limit a sightline.
export const walkSpawn = { x: 0, y: 0, z: 11 }
export const cells = [
  { id: 'A', name: 'Atrium',       x0: -6, x1:  6, z0:   4, z1:   16, height: 6.5 },
  { id: '1', name: 'Passage 1',    x0: -1.6, x1: 1.6, z0: 0, z1: 4, height: 3.6 },
  { id: 'B', name: 'Gallery',      x0: -6, x1:  6, z0: -12, z1:    0, height: 6.5 },
  { id: '2', name: 'Passage 2',    x0:  6, x1: 10, z0: -7.6, z1: -4.4, height: 3.6 },
  { id: 'C', name: 'Observatory',  x0: 10, x1: 22, z0: -12, z1:    0, height: 6.5 },
]

// Adjacent cells share a rectangular opening where their bounds meet.
export const portals = cells.slice(1).map((b, i) => {
  const a = cells[i]
  const axis = a.x1 === b.x0 ? 'x' : 'z'
  const along = axis === 'x' ? 'z' : 'x'
  return {
    axis, at: axis === 'x' ? b.x0 : a.z0,
    lo: Math.max(a[along + '0'], b[along + '0']),
    hi: Math.min(a[along + '1'], b[along + '1']),
    top: Math.min(a.height, b.height),
  }
})

// Build the opaque part of each wall once for rendering, collision and the map.
export const walkSolids = []
export const walls = cells.map(({ x0, x1, z0, z1, height }, i) => {
  const faces = []
  function side(axis, at, inward, start, end) {
    function wall(lo, hi, bottom) {
      if (lo >= hi || bottom >= height) return
      faces.push({ axis, at, inward, lo, hi, bottom })
      const back = at - inward * .25
      const a = Math.min(at, back), b = Math.max(at, back)
      walkSolids.push(axis === 'x'
        ? { min: [a, bottom, lo], max: [b, height, hi] }
        : { min: [lo, bottom, a], max: [hi, height, b] })
    }
    const door = [portals[i-1], portals[i]].find(p => p?.axis === axis && p.at === at)
    if (!door) return wall(start, end, 0)
    wall(start, door.lo, 0)
    wall(door.lo, door.hi, door.top)
    wall(door.hi, end, 0)
  }
  side('x', x0, 1, z0, z1)
  side('x', x1, -1, z0, z1)
  side('z', z0, 1, x0, x1)
  side('z', z1, -1, x0, x1)
  walkSolids.push({ min: [x0, -0.25, z0], max: [x1, 0, z1] },
    { min: [x0, height, z0], max: [x1, height + .25, z1] })
  return faces
})

// Relay. Keep the two spawn lanes open at eye height. The four towers
// break diagonal sightlines. Each corner pad leads onto a real side deck.
const yard = []
function relayBox(material, x, z, w, d, h, bottom = 0) {
  yard.push({ material, min: [x-w/2,bottom,z-d/2], max: [x+w/2,h,z+d/2] })
}
relayBox('floor', 0,0,30,26,0,-1)
relayBox('hub', 0,0,3.8,3.8,.85)
const lifts = []
for (const side of [-1,1]) {
  relayBox('wall', 15.5*side,0,1,28,6.25)
  relayBox('wall', 0,13.5*side,30,1,6.25)
  relayBox('deck', 13.25*side,0,3.5,13,3.6)
  for (const end of [-1,1]) {
    relayBox('tower', side*5.35,end*5.35,2.7,2.7,3.3)
    lifts.push(pad('Rail', side*12.7,0,end*10,1.2, side*13,end*4.5))
  }
}

export const relay = {
  id: 'relay', name: 'Relay', solids: yard, pads: lifts,
  starts: [[-2,10],[2,-10],[-9,0],[9,0],[-9,-9],[9,9],[-9,9],[9,-9]]
    .map(([x,z],i) => ({ x, y: 0, z, yaw: i < 2 ? i*Math.PI : Math.atan2(-x,z) })),
}
