// Optional Playwright CLI check. Use a fresh loopback session as described
// in docs/architecture.md. Inspect the on-screen readouts and actual WebGL.
async function checkPrediction(page) {
  const local = await page.evaluate(() => location.hostname === '127.0.0.1' &&
    location.pathname === '/prediction.html')
  if (!local) throw Error('Open the local Client prediction lesson first.')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.reload()
  const key = page.keyboard
  const read = id => page.locator('#' + id).textContent()
  async function expect(id, text) {
    const actual = await read(id)
    if (actual !== text) throw Error(id + ' showed ' + actual + ', expected ' + text)
  }
  async function runToFreeze() {
    const target = Number((await read('clock')).split(' ')[1]) + 48
    await key.press('f')
    await key.down('Shift')
    await key.down('w')
    try {
      await page.waitForFunction(t => !document.getElementById('pause').hidden &&
        document.getElementById('reason').textContent === 'Frozen · t' + t,
      target, { timeout: 5000 })
    } finally {
      await key.up('w')
      await key.up('Shift')
    }
  }

  await page.locator('#clock').waitFor()
  for (const [i, delay] of [0,100,200,400,600].entries()) {
    await key.press(String(i + 1))
    await expect('delay', delay + ' ms')
  }
  await key.press('3')
  await key.press('v')
  await runToFreeze()
  await expect('clock', 'Tick 48')
  await expect('snapshot', 'Snapshot #6')
  await expect('journey', 't36 → t48')
  await expect('processed', 'Applied #36')
  await expect('ack', 'Ack #24')
  await expect('replay', '24 replayed')
  await expect('gap', '1.60 m')
  await expect('correction', '0.00 m')

  // Scrubbing changes only the replay camera. Read immediately after each
  // redraw, before the compositor can discard the default framebuffer.
  const pixels = await page.evaluate(() => {
    const canvas = document.getElementById('world')
    const gl = canvas.getContext('webgl2')
    const { width, height } = canvas
    function capture(id) {
      document.getElementById(id).click()
      const bytes = new Uint8Array(width*height*4)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
      if (gl.isContextLost() || gl.getError()) throw Error('WebGL readback failed')
      return new Uint32Array(bytes.buffer)
    }
    const start = capture('rewind'), end = capture('latest'), restore = capture('rewind')
    let confirmed = 0, predicted = 0, drift = 0
    for (let i = 0; i < start.length; i++) {
      if (start[i] !== restore[i]) drift++
      if (start[i] === end[i]) continue
      if (i % width < Math.floor(width / 2)) confirmed++
      else predicted++
    }
    const report = { width, height, confirmed, predicted, drift }
    if (confirmed || drift || !predicted) throw Error(JSON.stringify(report))
    return report
  })
  await expect('gap', '0.00 m')
  await expect('predicted-pos', await read('snapshot-pos'))
  for (let i = 0; i < 12; i++) await page.locator('#scrub').press('ArrowRight')
  await expect('predicted-pos', await read('server-pos'))
  await expect('gap', '0.80 m')
  await expect('clock', 'Tick 48')
  await page.locator('#scrub').press('End')
  await expect('gap', '1.60 m')
  await key.press('n')
  await expect('clock', 'Tick 49')
  await expect('age', '108 ms')
  await expect('pending', '25 pending')
  await key.press('x')
  await runToFreeze()
  await expect('clock', 'Tick 97')
  const peak = await read('peak')
  if (!(Number.parseFloat(peak.split(' ')[1]) > 0)) throw Error('Missing correction')

  // With the same controls and no push, prediction follows the same path
  // at all available delays. Only the time of confirmation changes.
  const results = []
  for (let rtt = 0; rtt <= 600; rtt += 50) {
    await key.press('r')
    await page.waitForFunction(() => document.getElementById('clock').textContent === 'Tick 0')
    if (rtt === 0) await page.locator('#rtt').press('Home')
    else await key.press(']')
    await expect('delay', rtt + ' ms')
    await runToFreeze()
    const half = rtt * 120 / 2000
    const sent = Math.floor((48 - half)/6)*6
    const ack = Math.max(0, sent - half)
    await expect('clock', 'Tick 48')
    await expect('ack', 'Ack #' + ack)
    await expect('correction', '0.00 m')
    await expect('age', Math.round((48 - sent)*1000/120) + ' ms')
    const pos = (await read('predicted-pos')).trim().split(/\s+/)
    if (pos[2] !== '7.42') throw Error('Predicted player drifted at ' + rtt + ' ms')
    results.push([rtt, ack, await read('gap')])
  }

  // At 1052 × 800 the field is exactly 9:10. Check the actual second
  // viewport as well as the labels at the boundary and one pixel either side.
  const views = []
  for (const width of [1051,1052,1053]) {
    await page.setViewportSize({ width, height: 800 })
    await page.waitForFunction(() => {
      const canvas = document.getElementById('world')
      return canvas.width === Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 1.5))
    }, null, { timeout: 2000 })
    views.push(await page.evaluate(() => {
      const canvas = document.getElementById('world')
      const gl = canvas.getContext('webgl2')
      const viewport = gl.getParameter(gl.VIEWPORT)
      const labels = getComputedStyle(document.getElementById('panes')).flexDirection
      const stacked = canvas.width * 10 <= canvas.height * 9
      const actual = viewport[2] === canvas.width && viewport[3] < canvas.height
      if (actual !== stacked || labels !== (stacked ? 'column' : 'row')) {
        throw Error('Cameras and labels diverged at ' + innerWidth + ' × ' + innerHeight)
      }
      return [canvas.width,canvas.height,labels]
    }))
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  return { pixels, peak, delays: results, views }
}
