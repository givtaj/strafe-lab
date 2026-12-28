import { grid, label, line, dot, lime, teal, white, muted, navy } from './plot.js'

// Example events, in seconds since elimination. The server and player can change these times.
const timelines = [
  [
    { at: 0, name: 'Spectate', note: 'Your teammates can still win the round.' },
    { at: 12, name: 'Freeze', note: 'A new round starts. You can buy equipment.' },
    { at: 16, name: 'Move', note: 'Freeze time ends. Both teams can move.' },
  ],
  [
    { at: 0, name: 'Out', note: 'The other players keep scoring.' },
    { at: 2, name: 'Move', note: 'You respawn on input. The match continues.' },
  ],
]

export function phase(index, seconds) {
  const stages = timelines[index]
  return stages.findLast(stage => stage.at <= seconds)
}

const duration = 20
const x = seconds => 40 + 560 * seconds / duration

function draw(ctx, index, seconds) {
  grid(ctx)
  const stages = timelines[index]
  const current = phase(index, seconds)
  label(ctx, current.name.toUpperCase(), 40, 48, lime, 'left', 28)
  label(ctx, '+' + seconds + ' s', 600, 48, white, 'right', 24)
  label(ctx, current.note, 40, 90, white, 'left', 20)
  for (const [i, stage] of stages.entries()) {
    const start = x(stage.at)
    const end = x(stages[i + 1]?.at ?? duration)
    const active = stage === current
    ctx.fillStyle = active ? lime : '#23444d'
    ctx.fillRect(start, 156, end - start - 2, 48)
    label(ctx, stage.name, (start + end) / 2, 180, active ? navy : white, 'center', 20)
    label(ctx, stage.at + 's', start, 229, teal, 'center')
  }
  label(ctx, duration + 's', 600, 229, muted, 'center')
  line(ctx, 40, 139, 600, 139, muted)
  line(ctx, 40, 139, x(seconds), 139, lime, 4)
  dot(ctx, x(seconds), 139, lime, 8)
  line(ctx, 24, 266, 616, 266, '#39515c', 1)
  label(ctx, index === 0 ? '12s  Next round' : '2s  Respawn input', 24, 292, muted)
  label(ctx, index === 0 ? '16s  Freeze ends' : 'Same match', 616, 292, teal, 'right')
  const wait = stages.at(-1).at - seconds
  return wait > 0 ? wait + ' s until movement' : 'Free to move'
}

export default {
  related: {
    text: 'A mode changes what an elimination costs. The times here are examples. Quake III also has team modes such as Capture the Flag, where the winner is decided by captures.',
    source: 'Quake III scoring',
    url: 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/g_main.c',
  },
  title: 'When can you move again?',
  instruction: 'Scrub through the first 20 seconds after elimination and compare the example return times.',
  label: 'Time since elimination', min: 0, max: duration, step: 1, initial: 6,
  format: value => value + ' s',
  panels: [
    {
      game: 'Counter-Strike 1.6',
      see: 'You spectate while teammates play out the round.',
      play: 'One life per round makes staying alive valuable.',
      engine: 'The server controls round resets, freeze time and the buy window.',
      source: 'Valve · Round settings',
      url: 'https://help.steampowered.com/en/faqs/view/081A-106F-B906-1A7A',
    },
    {
      game: 'Quake III Arena',
      see: 'In free-for-all you rejoin a match already in progress.',
      play: 'Respawn and chase the leader before the score limit.',
      engine: 'After a delay, the server accepts respawn input or can force a return.',
      source: 'id Software · Respawn checks',
      url: 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/game/g_active.c#L936-L953',
    },
  ],
  draw,
}
