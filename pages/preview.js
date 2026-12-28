import { createServer } from 'node:http'

// Serve a single in-memory Pages build. No path from a request reaches
// the filesystem. The room emulator listens on a separate loopback port.
export function preview(bundle) {
  const types = { html:'text/html', js:'text/javascript', css:'text/css' }
  const prefix = '/strafe-lab/'
  return createServer((req,res) => {
    const host = '127.0.0.1:'+req.socket.localPort
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://'+host)) {
      return res.writeHead(403).end()
    }
    const path = req.url.split('?')[0]
    const key = path.slice(prefix.length) || 'index.html'
    if (req.method !== 'GET' || !path.startsWith(prefix) || !bundle.has(key)) {
      return res.writeHead(404).end()
    }
    const type = types[key.split('.').pop()] || 'text/plain'
    res.writeHead(200,{ 'Content-Type':type+'; charset=utf-8', 'Cache-Control':'no-store',
      'Cross-Origin-Resource-Policy':'same-origin', 'X-Frame-Options':'DENY',
      'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer' })
    res.end(bundle.get(key))
  })
}
