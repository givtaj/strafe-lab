import { mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assets } from '../server/assets.js'

// Build from an allowlist, never by copying the checkout. The HTTP adapter
// and stream decoder stay local. The worker needs only the portable room.
const root = fileURLToPath(new URL('../', import.meta.url))
const output = resolve(process.argv[2] ?? 'output/pages/strafe-lab')
const files = new Map([...assets].map(path => [path.slice(1), path.slice(1)]))
files.delete('src/stream.js')
files.set('src/transport.js', 'pages/transport.js')
for (const name of ['LICENSE', 'server/room.js', 'server/arena.js', 'server/bot.js',
  'pages/worker.js', 'pages/ports.js']) files.set(name, name)

const policy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
  "worker-src 'self'", "connect-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ')

function page(html) {
  return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">
  <meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="${policy}">`)
    .replace('Local Node server', 'Browser worker')
    .replace('Waiting for the local server.', 'Starting the race in this browser.')
    .replace('Reconnect to the local server', 'Reconnect to the browser worker')
    .replace(/<aside aria-labelledby="arena">[\s\S]*?<\/aside>/, `<aside aria-labelledby="arena">
          <div><span class="label">No installation</span>
          <h3 id="arena">One browser, two players</h3></div>
          <a href="https://github.com/givtaj/strafe-lab#run-locally">Node version ↗</a>
          <p>Use the same browser profile for both tabs. A shared worker runs the race and the bot. Without shared workers you can still play solo.</p>
        </aside>`)
}

await mkdir(output, { recursive: true })
if ((await readdir(output)).length) throw Error('Choose an empty directory with npm run build:pages -- <directory>')
for (const [name, source] of files) {
  const path = join(root, source)
  if (await realpath(path) !== path) throw Error('Expected a regular source path for ' + source)
  const text = await readFile(path, 'utf8')
  const target = join(output, name)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, name.endsWith('.html') ? page(text) : text, { flag: 'wx' })
}
await writeFile(join(output, '.nojekyll'), '', { flag: 'wx' })
console.log('Built', files.size + 1, 'files in', output)
