import doorways, { sightline, strafe } from './doorways.js'

// Use the same geometry and visibility test as the full lesson. The guide
// itself never requests WebGL, opens a race seat or contacts the Mac launcher.
const figure = document.querySelector('figure')
const offset = figure.querySelector('input')
const output = figure.querySelector('output')
const compare = document.querySelector('.start')
const views = [...figure.querySelectorAll('.pair > div')].map((element, index) => {
  const panel = index === 0 ? 0 : doorways.panels.length - 1
  element.querySelector('strong').textContent = doorways.panels[panel].game
  return { panel, ctx: element.querySelector('canvas').getContext('2d'), state: element.querySelector('span') }
})

function draw() {
  const metres = offset.valueAsNumber
  output.value = doorways.format(metres)
  compare.href = 'learn.html?offset=' + metres + '#doorways'
  const readings = [output.value]
  for (const { panel, ctx, state } of views) {
    doorways.draw(ctx, panel, metres, false)
    const shown = sightline(panel, metres, false)
    state.textContent = shown ? 'Visible' : 'Hidden'
    state.classList.toggle('visible', shown)
    readings.push(doorways.panels[panel].game + ' centre ' + state.textContent.toLowerCase())
  }
  offset.setAttribute('aria-valuetext', readings.join('. '))
}

Object.assign(offset, { min: doorways.min, max: doorways.max, step: doorways.step, value: 1.6 })
offset.addEventListener('input', draw)
window.addEventListener('keydown', event => {
  const step = strafe(event)
  if (!step || event.isComposing || event.defaultPrevented) return
  event.preventDefault()
  offset.stepUp(step)
  draw()
})
draw()
figure.hidden = false
window.addEventListener('pageshow', draw)
