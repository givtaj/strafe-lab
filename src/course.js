export const spawn = { x: 0, y: 0, z: 10 }
export const gates = [
  { x: 0, z: 0 },
  { x: -5, z: -14 },
  { x: 4, z: -30 },
]
export const opening = 2.4 // Half width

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
    block(mid - 0.24, 0, z - 0.43, mid + 0.24, 3.7, z + 0.43, 'iron')
  }
  block(x - 2.88, 3.7, z - 0.43, x + 2.88, 4.16, z + 0.43, 'iron')
}
