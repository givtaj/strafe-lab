// Run from a fresh local Gate triggers page in a separate Playwright session.
// The only state we inspect is the public HUD and the rendered canvas.
async function checkGates(page) {
  const local = await page.evaluate(() => location.hostname === '127.0.0.1' &&
    location.pathname === '/' && new URLSearchParams(location.search).get('triggers') === '')
  if (!local) throw Error('Open the loopback /?triggers page to check the gate run.')
  await page.reload()
  await page.locator('#trace').waitFor()
  const key = page.keyboard
  async function expect(id, text) {
    const actual = await page.locator('#' + id).textContent()
    if (actual !== text) throw Error(id + ' showed ' + actual + ', expected ' + text)
  }

  await key.press('f')
  await key.press('l')
  await key.down('w')
  try {
    await page.waitForFunction(() => document.getElementById('entry-count').textContent === '1 entry',
      null, { timeout: 10000 })
  } finally {
    await key.up('w')
  }
  await expect('action', 'Entry paused')
  await expect('trace-clock', 'Tick 291')
  await expect('occupancy', '1 tick')
  await expect('goal', 'Gate 02')
  await expect('light-reader', 'LightsGate 011 queued')

  await page.locator('#step-once').click()
  for (let i = 0; i < 58; i++) await key.press('n')
  await expect('trace-clock', 'Tick 350')
  await expect('occupancy', '60 ticks')
  await expect('entry-count', '1 entry')
  await expect('messages', 't291gate.entergate-01')

  // Read back immediately after each button's synchronous redraw, before the
  // browser can discard the WebGL drawing buffer. The camera stays paused.
  const pixels = await page.evaluate(() => {
    const canvas = document.getElementById('world')
    const gl = canvas.getContext('webgl2')
    const { width, height } = canvas
    function capture(id) {
      document.getElementById(id).click()
      const bytes = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      if (gl.isContextLost() || gl.getError()) throw Error('Gate rendering failed')
      return new Uint32Array(bytes.buffer)
    }
    const before = capture('volumes')
    function changed(next) {
      let count = 0
      for (let i = 0; i < next.length; i++) if (before[i] !== next[i]) count++
      return count
    }
    const boxes = changed(capture('volumes'))
    const restored = changed(capture('volumes'))
    const lights = changed(capture('hold'))
    if (!boxes || restored || !lights) throw Error(JSON.stringify({ boxes, restored, lights }))
    return { width, height, boxes, restored, lights }
  })
  await expect('trace-clock', 'Tick 350')
  await expect('hud-reader', 'HUDGate 02Tick 291')
  await expect('light-reader', 'LightsGate 02t291 → t350')
  await expect('entry-count', '1 entry')
  await key.press('r')
  await page.waitForFunction(() => document.getElementById('trace-clock').textContent === 'Tick 0')
  await expect('entry-count', '0 entries')
  await expect('light-reader', 'LightsGate 01Ready')
  return { entered: 291, delivered: 350, entries: 1, ticksInside: 60, pixels }
}
