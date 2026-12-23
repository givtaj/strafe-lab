import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

// Loopback only. Keep the Git directory, tests and local captures off the server.
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' }
const port = Number(process.env.PORT ?? 4178)

createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const file = path === '/' ? '/index.html' : path
  if (/^\/(index\.html|style\.css|src\/[\w-]+\.js)$/.test(file)) {
    try {
      const body = await readFile(new URL('.' + file, import.meta.url))
      const type = types[file.split('.').pop()]
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(body)
      return
    } catch (error) {
      if (error.code !== 'ENOENT') console.error(error)
    }
  }
  res.writeHead(404).end()
}).listen(port, '127.0.0.1', () => console.log('Strafe Lab  http://127.0.0.1:' + port))
