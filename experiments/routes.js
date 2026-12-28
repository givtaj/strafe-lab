// Hold W at the initial heading. Durations are ticks and jumps are single presses.
function hold(ticks, { right = 0, jump = false } = {}) {
  return Array.from({ length: ticks }, (_, i) => ({
    forward: 1, right, jump: jump && i === 0, yaw: 0,
  }))
}

export const lap = [
  ...hold(160),
  ...hold(90, { right: -1 }), // A into the left lane
  ...hold(20),
  ...hold(125, { jump: true }), // Clear the first hurdle from about 2 m away
  ...hold(110, { right: 1 }), // D around the block
  ...hold(15),
  ...hold(55, { jump: true }), // Clear the second hurdle
  ...hold(80, { right: 1 }),
  ...hold(40),
  ...hold(10), // Keep moving after the finish
]

// Jump against the clay block to the right of gate 01 and slide into the east wall.
export const corner = [
  ...hold(175, { right: 1 }),
  ...hold(85, { right: 1, jump: true }),
]
