// This checkout also holds tests, recordings and server code. Serve only
// the browser entry points and their modules, even in a dirty working tree.
const pages = ['index', 'guide', 'learn', 'portals', 'prediction', 'match']
const modules = [
  'agents', 'bsp', 'connection', 'course', 'doorways', 'gates', 'guide', 'input',
  'latency', 'learn', 'loop', 'main', 'map', 'match-map', 'match-ui', 'match',
  'movement', 'network', 'playback', 'plot', 'portal-render', 'portals', 'prediction',
  'race', 'render', 'rounds', 'runners', 'scene', 'scope', 'simulation', 'steering',
  'stream', 'switchback', 'trace', 'transport', 'updraft-light', 'updraft', 'visibility',
]
export const assets = new Set([
  ...pages.flatMap(name => ['/' + name + '.html', '/' + (name === 'index' ? 'style' : name) + '.css']),
  ...modules.map(name => '/src/' + name + '.js'),
])
