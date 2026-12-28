import { grid, label, line, dot, lime, white, muted, teal, navy } from './plot.js'

// Ideal continuous updates with symmetric delay. Motion begins at constant
// speed as soon as the command reaches each endpoint. No loss or smoothing.
const elapsed = 400
const speed = 8
export function positions(predicted, roundTrip) {
  const distance = delay => speed * Math.max(0, elapsed - delay) / 1000
  const response = predicted ? 0 : roundTrip
  return {
    response,
    displayed: distance(response),
    server: distance(roundTrip / 2),
    confirmed: distance(roundTrip),
  }
}

function draw(ctx, index, roundTrip) {
  const state = positions(index === 1, roundTrip)
  grid(ctx)
  label(ctx, `${elapsed} ms AFTER KEYPRESS`, 24, 30, muted)
  label(ctx, `HELD AT ${speed} m/s`, 616, 30, muted, 'right')
  const start = 198, end = 518
  const coordinate = metres => start + (end - start) * metres / (speed * elapsed / 1000)
  const serverX = coordinate(state.server)
  line(ctx, serverX, 58, serverX, 254, teal, 2, [4, 5])
  function track(name, y, metres, color) {
    const x = coordinate(metres)
    label(ctx, name, 24, y, color)
    line(ctx, start, y, end, y, '#3a515c', 3)
    for (let mark = start; mark <= end; mark += 40) {
      line(ctx, mark, y - 6, mark, y + 6, '#526b76', 2)
    }
    line(ctx, start, y, x, y, color, 4)
    dot(ctx, x, y, navy, 12)
    dot(ctx, x, y, color, 8)
    label(ctx, metres.toFixed(2) + ' m', 616, y, color, 'right')
  }
  track('On screen', 84, state.displayed, lime)
  track('Server now', 156, state.server, teal)
  track('Last confirmed', 228, state.confirmed, white)
  line(ctx, 24, 266, 616, 266, '#39515c', 1)
  label(ctx, `Input → server  ${roundTrip / 2} ms`, 24, 292, muted)
  label(ctx, `Server → client  ${roundTrip / 2} ms`, 616, 292, muted, 'right')
  return `First movement after ${state.response} ms`
}

export default {
  related: {
    text: 'Half-Life, Counter-Strike and Quake III also use client prediction. Movement you see immediately can still be corrected by the server. Here we assume constant speed and equal delays each way, with no lost packets or corrections.',
    source: 'Quake III command replay',
    url: 'https://github.com/id-Software/Quake-III-Arena/blob/master/code/cgame/cg_predict.c',
  },
  title: 'When does your movement appear?',
  instruction: 'Raise the round trip from 0 to 200 ms and compare the three positions in this simplified model.',
  label: 'Round-trip delay',
  min: 0, max: 300, step: 10, initial: 200,
  format: ms => ms + ' ms',
  panels: [
    {
      game: 'Quake',
      see: 'The screen shows the last position received from the server.',
      play: 'Notice how much farther the server has already moved.',
      engine: 'This model waits for confirmation and omits the original client’s interpolation.',
      source: 'id Software · Client updates',
      url: 'https://github.com/id-Software/Quake/blob/master/WinQuake/cl_main.c#L429-L442',
    },
    {
      game: 'QuakeWorld',
      see: 'Your screen can lead the server while input is in flight.',
      play: 'Find the gap between your predicted and confirmed positions.',
      engine: 'The client predicts motion by replaying pending commands from the latest server state.',
      source: 'id Software · Client prediction',
      url: 'https://github.com/id-Software/Quake/blob/master/QW/client/cl_pred.c#L150-L171',
    },
  ],
  draw,
}
