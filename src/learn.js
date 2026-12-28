import doorways, { strafe } from './doorways.js'
import steering from './steering.js'
import latency from './latency.js'
import rounds from './rounds.js'
import agents from './agents.js'

const lessons = { doorways, steering, latency, rounds, agents }
const editions = {
  Quake: '1996 · Original',
  QuakeWorld: 'Network update',
  'Half-Life': '1998 · GoldSrc',
  'Counter-Strike 1.6': 'GoldSrc',
  'Quake III Arena': '1999 · id Tech 3',
}
const find = selector => document.querySelector(selector)
const slider = find('#parameter')
const match = find('#match')
const pair = find('#pair')
const panels = Array.from({ length: 2 }, (_, side) => {
  const panel = find('#panel').content.firstElementChild.cloneNode(true)
  pair.append(panel)
  const select = panel.querySelector('select')
  select.setAttribute('aria-label', side ? 'Right game' : 'Left game')
  for (const [i, entry] of doorways.panels.entries()) select.add(new Option(entry.game, i))
  select.onchange = () => {
    indices[side] = Number(select.value)
    updatePanels()
  }
  return panel
})

let lesson, indices
function updatePanels() {
  const choose = lesson === doorways
  panels.forEach((panel, side) => {
    const index = indices[side]
    const entry = lesson.panels[index]
    const heading = panel.querySelector('h2')
    heading.hidden = choose
    heading.textContent = entry.game
    const select = panel.querySelector('select')
    select.hidden = !choose
    select.value = index
    panel.querySelector('.edition').textContent = editions[entry.game]
    panel.querySelector('.see').textContent = entry.see
    panel.querySelector('.feel').textContent = entry.play
    panel.querySelector('.engine').textContent = entry.engine
    const link = panel.querySelector('.source')
    link.textContent = entry.source
    link.href = entry.url

    const canvas = panel.querySelector('canvas')
    canvas.classList.toggle('pixel', !!entry.pixel)
    canvas.width = entry.pixel ? 320 : 960
    canvas.height = canvas.width / 2
  })
  draw()
}

function draw() {
  const value = slider.valueAsNumber
  find('output').value = lesson.format(value)
  slider.setAttribute('aria-valuetext', lesson.format(value))
  panels.forEach((panel, side) => {
    const canvas = panel.querySelector('canvas')
    const ctx = canvas.getContext('2d')
    const scale = canvas.width / 640
    ctx.save()
    ctx.scale(scale, scale)
    const result = lesson.draw(ctx, indices[side], value, match.checked)
    ctx.restore()
    panel.querySelector('.metric').textContent = result
    canvas.setAttribute('aria-label', lesson.panels[indices[side]].game + ' · ' + result)
  })
}

function openLesson() {
  const key = location.hash.slice(1)
  lesson = Object.hasOwn(lessons, key) ? lessons[key] : doorways
  const links = [...document.querySelectorAll('nav a')]
  const active = links.findIndex(a => lessons[a.hash.slice(1)] === lesson)
  for (const [i, a] of links.entries()) {
    if (i === active) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  const next = links[active + 1]
  find('#next').href = next.href
  find('#next').textContent = next.textContent.replace(' ↗', '') + ' →'
  find('h1').textContent = lesson.title
  find('#instruction').textContent = lesson.instruction
  const connection = find('#connection')
  const link = document.createElement('a')
  link.textContent = lesson.related.source
  link.href = lesson.related.url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  connection.replaceChildren(lesson.related.text + ' ', link)
  if (lesson === latency) {
    const play = document.createElement('a')
    play.href = 'prediction.html'
    play.textContent = 'Try client prediction in first person →'
    connection.append(' · ', play)
  }
  if (lesson === latency || lesson === agents) {
    const race = document.createElement('a')
    race.href = 'match.html'
    race.textContent = lesson === latency ? 'Compare two live tabs →' : 'Change the bot’s route →'
    connection.append(' · ', race)
  }
  find('#widths').hidden = lesson !== doorways
  find('label[for="parameter"]').textContent = lesson.label
  Object.assign(slider, { min: lesson.min, max: lesson.max, step: lesson.step })
  reset()
  window.scrollTo(0, 0)
}

function reset() {
  match.checked = false
  slider.value = lesson.initial
  indices = [0, lesson.panels.length - 1]
  updatePanels()
}

slider.oninput = draw
match.onchange = draw
window.addEventListener('keydown', event => {
  if (lesson !== doorways || event.target.tagName === 'SELECT' || event.isComposing || event.defaultPrevented) return
  const step = strafe(event)
  if (!step) return
  event.preventDefault()
  slider.stepUp(step)
  draw()
})
find('#reset').onclick = reset
window.addEventListener('hashchange', openLesson)
openLesson()

// Keep the guide's sightline for the first comparison. Reset and later
// lesson changes still use the standard starting positions.
const offset = new URLSearchParams(location.search).get('offset')
if (lesson === doorways && offset?.trim() && +offset >= doorways.min && +offset <= doorways.max) {
  slider.valueAsNumber = Number(offset)
  draw()
}
