import { grid, label, line, dot, lime, white, muted, teal, navy } from './plot.js'

// Uncalibrated SI values for the same 0.60 s jump, viewed from above.
const takeoff = 8
const models = [
  { target: 1.6, acceleration: 32 },
  { target: takeoff, acceleration: 8 },
]

// Holding a fixed heading lets us integrate directly. Accelerate until the
// component along that heading reaches its target, then coast.
export function flight(index, degrees, seconds) {
  const { target, acceleration } = models[index]
  const angle = degrees * Math.PI / 180
  const forward = Math.cos(angle), side = Math.sin(angle)
  const room = Math.max(0, target - takeoff * forward)
  const accelerating = Math.min(seconds, room / acceleration)
  const gain = acceleration * accelerating
  const distance = gain * (seconds - accelerating / 2)
  return {
    x: takeoff * seconds + distance * forward,
    y: distance * side,
    speed: Math.hypot(takeoff + gain * forward, gain * side),
  }
}

function draw(ctx, index, degrees) {
  grid(ctx)
  label(ctx, 'TOP VIEW · 0.60 s', 24, 30, muted)
  label(ctx, `HELD INPUT ${degrees}°`, 616, 30, white, 'right')
  const x = 48, y = 216, scale = 90
  const end = x + takeoff * 0.6 * scale
  line(ctx, x, y, end, y, teal, 3, [8, 6])
  dot(ctx, end, y, teal, 12)
  dot(ctx, end, y, navy, 8)
  label(ctx, 'No input', end, y + 28, teal, 'center')
  label(ctx, '8 m/s start', x, y + 28)

  const angle = degrees * Math.PI / 180
  const ax = x + 76 * Math.cos(angle), ay = y - 76 * Math.sin(angle)
  line(ctx, x, y, ax, ay, white, 3)
  for (const a of [angle - 0.5, angle + 0.5]) {
    line(ctx, ax, ay, ax - 14 * Math.cos(a), ay + 14 * Math.sin(a), white, 3)
  }

  let px = x, py = y, point
  for (let i = 1; i <= 24; i++) {
    point = flight(index, degrees, i / 40)
    const nx = x + point.x * scale, ny = y - point.y * scale
    line(ctx, px, py, nx, ny, lime, 4)
    if (i % 4 === 0) dot(ctx, nx, ny, lime, 5)
    px = nx
    py = ny
  }
  dot(ctx, x, y, white, 7)
  dot(ctx, px, py, lime, 9)
  dot(ctx, px, py, navy, 4)
  const { target, acceleration } = models[index]
  line(ctx, 24, 266, 616, 266, '#39515c', 1)
  label(ctx, `Target along input  ${target} m/s`, 24, 292, muted)
  label(ctx, `Gain rate  ${acceleration} m/s²`, 616, 292, lime, 'right')
  return `Landing speed ${point.speed.toFixed(2)} m/s`
}

export default {
  related: {
    text: 'The Half-Life SDK also caps the speed component along your airborne input. The cap leaves sideways momentum intact. These diagrams use invented values in metres per second. They cannot tell you the exact speed of a Counter-Strike 1.6 jump.',
    source: 'Valve SDK movement',
    url: 'https://github.com/ValveSoftware/halflife/blob/master/pm_shared/pm_shared.c',
  },
  title: 'How does air steering change a jump?',
  instruction: 'Compare 60° and 90° in this uncalibrated model, then find where each lime path starts to bend.',
  label: 'Input angle from forward',
  min: 0, max: 90, step: 1, initial: 85,
  format: degrees => degrees + '°',
  panels: [
    {
      game: 'Quake',
      see: 'The path stays straight until the input points almost sideways.',
      play: 'Try a near-perpendicular strafe to gain speed.',
      engine: 'Acceleration stops when velocity projected onto the input direction reaches a low cap.',
      source: 'id Software · Air acceleration',
      url: 'https://github.com/id-Software/Quake/blob/master/WinQuake/sv_user.c#L194-L215',
    },
    {
      game: 'Quake III Arena',
      see: 'The path curves gradually over a wider range of angles.',
      play: 'Try a diagonal strafe and watch the landing speed.',
      engine: 'A lower acceleration rate builds speed toward the full target along the input direction.',
      source: 'id Software · Air movement',
      url: 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/bg_pmove.c#L570-L607',
    },
  ],
  draw,
}
