import { grid, label, line, dot, lime, teal, white, muted } from './plot.js'

// Hold every other condition fixed. The capacity, needs and travel times are illustrative.
const capacity = 12

export function choices(index, ammo) {
  if (index === 0) {
    return [
      { name: 'Ammo left', detail: 'Face target → Fire', selected: ammo > 0 },
      { name: 'Empty', detail: 'Take cover → Reload', selected: ammo === 0 },
    ]
  }
  const items = [
    { name: 'Ammo', need: capacity - ammo, seconds: 2 },
    { name: 'Health', need: 7, seconds: 3 },
  ]
  const best = Math.max(...items.map(item => item.need / item.seconds))
  return items.map(({ name, need, seconds }) => ({
    name, selected: need / seconds === best,
    detail: `${need} ÷ ${seconds}s = ${(need / seconds).toFixed(2)}`,
  }))
}

function draw(ctx, index, ammo) {
  grid(ctx)
  label(ctx, 'AMMO', 36, 40, white, 'left', 20)
  for (let i = 0; i < capacity; i++) {
    ctx.fillStyle = i < ammo ? teal : '#23444d'
    ctx.fillRect(118 + i * 31, 28, 24, 24)
  }
  label(ctx, ammo + ' / ' + capacity, 604, 40, white, 'right', 20)

  const paths = choices(index, ammo)
  line(ctx, 40, 166, 80, 166, lime, 4)
  for (const [i, path] of paths.entries()) {
    const y = i === 0 ? 112 : 220
    const color = path.selected ? lime : teal
    const width = path.selected ? 4 : 2
    line(ctx, 80, 166, 116, y, color, width)
    dot(ctx, 116, y, color, path.selected ? 8 : 5)
    label(ctx, path.name, 138, y, color, 'left', 22)
    line(ctx, 280, y, 317, y, color, width)
    label(ctx, path.detail, 340, y, path.selected ? white : muted, 'left', 21)
  }
  dot(ctx, 40, 166, lime, 8)
  line(ctx, 24, 266, 616, 266, '#39515c', 1)
  label(ctx, index === 0 ? 'Condition → Ordered tasks' : 'Item score = need ÷ travel time',
    24, 292, teal)
  const selected = paths.find(path => path.selected)
  return index === 0 ? selected.detail : 'Seek ' + selected.name.toLowerCase()
}

export default {
  related: {
    text: 'The decision thresholds are invented. The bigger difference is between a campaign character and a competitor playing the same match as you. Classic Counter-Strike relies on third-party bots, while Condition Zero includes bots.',
    source: 'Valve’s bot guide',
    url: 'https://help.steampowered.com/en/faqs/view/6D65-DA3B-3B87-EE40',
  },
  title: 'What changes the next decision?',
  instruction: 'Lower ammo from 12 to zero in this simplified model and find when each plan changes.',
  label: 'Ammo remaining', min: 0, max: capacity, step: 1, initial: 4,
  format: value => value + ' / ' + capacity,
  panels: [
    {
      game: 'Half-Life',
      see: 'A campaign soldier takes cover to reload.',
      play: 'A reload can give you time to move.',
      engine: 'The SDK soldier chooses a schedule of tasks when its ammo runs out.',
      source: 'Valve SDK · Soldier schedules',
      url: 'https://github.com/ValveSoftware/halflife/blob/master/dlls/hgrunt.cpp#L1964-L1971',
    },
    {
      game: 'Quake III Arena',
      see: 'A match bot picks between two pickups.',
      play: 'Predict where a rival low on ammo might go.',
      engine: 'The bot weighs inventory needs against travel time to reachable items.',
      source: 'id Software · Item selection',
      url: 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/botlib/be_ai_goal.c#L1289-L1328',
    },
  ],
  draw,
}
