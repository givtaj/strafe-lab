import { mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assets } from '../server/assets.js'

// Build from an allowlist, never by copying the checkout. The HTTP adapter
// and stream decoder stay local. The worker needs only the portable room.
const root = fileURLToPath(new URL('../', import.meta.url))
const output = resolve(process.argv[2] ?? 'output/pages/strafe-lab')
// The only opt-in network page has a pinned destination. A development
// build explicitly substitutes the local Worker before creating its CSP.
const local = process.argv[2] === '--preview'
if (process.argv[3]) throw Error('Specify an empty directory or --preview')
const endpoint = local ? 'ws://127.0.0.1:8787' : 'wss://strafe-lab-rooms.givtaj.workers.dev'
const files = new Map([...assets].map(path => [path.slice(1), path.slice(1)]))
files.delete('src/stream.js')
files.set('src/transport.js', 'pages/transport.js')
for (const name of ['LICENSE', 'server/room.js', 'server/arena.js', 'server/bot.js',
  'pages/worker.js', 'pages/ports.js', 'play.html', 'play.css', 'src/play.js', 'src/relay.js',
  'src/versus.js', 'src/versus-client.js', 'src/versus-hud.js', 'src/versus-audio.js',
  'src/pulse.js', 'src/invite.js', 'online/game.js', 'online/bots.js', 'online/combat.js']) files.set(name, name)

const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
  "worker-src 'self'", "connect-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ')

function page(html, name) {
  const invite = name === 'play.html'
  const csp = invite ? policy.replace("connect-src 'none'",'connect-src '+endpoint+'/v1/play') : policy
  if (invite) html = html.replace('wss://strafe-lab-rooms.givtaj.workers.dev',endpoint)
  return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="${csp}">`)
    .replace('<details id="shortcuts">', '<a href="play.html" class="invite">Play a friend</a>\n        <details id="shortcuts">')
    .replace('Local Node server', 'Browser worker')
    .replace('Waiting for the local server.', 'Starting the race in this browser.')
    .replace('Reconnect to the local server', 'Reconnect to the browser worker')
    .replace(/<aside aria-labelledby="arena">[\s\S]*?<\/aside>/, `<aside aria-labelledby="arena">
          <div><span class="label">Online · Two computers</span>
          <h3 id="arena">Play a friend</h3></div>
          <a href="play.html">Create invite ↗</a>
          <p>Share one link for a frag match or a race with two bots. Both players need a desktop browser, keyboard and mouse.</p>
        </aside>`)
}

const bundle = new Map()
for (const [name, source] of files) {
  const path = join(root, source)
  if (await realpath(path) !== path) throw Error('Expected a regular source path for ' + source)
  const text = await readFile(path, 'utf8')
  bundle.set(name,name.endsWith('.html') ? page(text,name) : text)
}
bundle.set('.nojekyll','')

if (local) {
  // The emulator build never gets written into the publication directory.
  const { preview } = await import('./preview.js')
  preview(bundle).listen(4189,'127.0.0.1',() => console.log('http://127.0.0.1:4189/strafe-lab/play.html'))
} else {
  await mkdir(output, { recursive:true })
  if ((await readdir(output)).length) throw Error('Choose an empty directory with npm run build:pages -- <directory>')
  for (const [name,text] of bundle) {
    const target = join(output,name)
    await mkdir(dirname(target), { recursive:true })
    await writeFile(target,text,{ flag:'wx' })
  }
  console.log('Built',bundle.size,'files in',output)
}
