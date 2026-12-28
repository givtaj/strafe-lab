import { makeServer } from './server/app.js'

const value = process.env.PORT ?? '4178'
if (!/^\d{1,5}$/.test(value) || Number(value) > 65535) {
  console.error('Use a decimal PORT between 0 and 65535. PORT=0 selects a free port.')
  process.exit(1)
}
const port = Number(value)
const server = makeServer()
server.once('error', error => {
  if (error.code !== 'EADDRINUSE') throw error
  console.error('Port ' + port + ' is busy. Use PORT=0 npm run dev for a separate local lab.')
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () =>
  console.log('Strafe Lab  http://127.0.0.1:' + server.address().port))
