// Start on the Sunwell page of an unused loopback server in a fresh session.
// Use the browser's real WebGL loss/restore events, including in the race.
async function checkRecovery(page) {
  const home = new URL(page.url())
  if (home.hostname !== '127.0.0.1' || home.pathname !== '/' || home.search) {
    throw Error('Open Sunwell on a fresh loopback server first')
  }
  const check = (ok, message) => { if (!ok) throw Error(message) }
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const report = []
  const read = id => page.locator('#' + id).textContent()
  const key = page.keyboard
  await page.setViewportSize({ width: 1280, height: 800 })
  for (const path of ['/', '/?triggers', '/portals.html', '/prediction.html', '/match.html']) {
    await page.goto(home.origin + path)
    const race = path === '/match.html'
    // The stream can go live between animation frames. The loading scene
    // already has a canvas width but no runner coordinates to compare.
    if (race) await page.waitForFunction(() =>
      document.getElementById('status').textContent === 'Live' &&
      document.getElementById('local-pos').textContent.trim() !== '' &&
      document.getElementById('input').textContent !== 'Input #0', null, { timeout: 6000 })
    await page.waitForFunction(() => document.getElementById('world').width > 300)
    const ext = await page.evaluateHandle(() =>
      document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context'))
    const error = page.locator('#error')
    const measure = race ? 'local-pos' : path.includes('portals') ? 'pose' :
      path.includes('prediction') ? 'score' : 'timer'
    const initial = await read(measure)
    await ext.evaluate(e => e.loseContext())
    await error.waitFor({ state: 'visible', timeout: 3000 })
    await key.down('w')
    try {
      await key.press('Space')
      await page.setViewportSize({ width: 1180, height: 780 })
      await ext.evaluate(e => e.restoreContext())
      await error.waitFor({ state: 'hidden', timeout: 6000 })
      await page.waitForTimeout(350)
      const after = await read(measure)
      check(after === initial, path + ' changed during graphics loss ' + JSON.stringify({ initial, after }))
      if (race) check(await read('score') === '0.000 s', 'Race clock started during graphics loss')
      check(!await page.evaluate(() => document.getElementById('world').getContext('webgl2').isContextLost()),
        path + ' did not recover')
    } finally {
      await key.up('w')
      await ext.dispose()
    }
    await key.down('w')
    try {
      await page.waitForFunction(([id, before]) => document.getElementById(id).textContent !== before,
        [measure, initial], { timeout: 5500 })
    } finally { await key.up('w') }
    report.push({ path, before: initial, moved: await read(measure) })
    if (race) {
      // Reconnect mid-strafe. The server may finish already queued commands
      // and coast to a stop. A stale held key must never resume running.
      await key.down('d')
      try {
        await page.locator('#rejoin').click()
        await page.waitForFunction(() => document.getElementById('status').textContent === 'Live')
        await page.waitForTimeout(1200)
        const stopped = await read('local-pos')
        await page.waitForTimeout(500)
        check(await read('local-pos') === stopped, 'Held strafe crossed a reconnect')
      } finally { await key.up('d') }

      // Keep snapshots flowing, but stall one POST. Losing the renderer
      // stops sampling, so the pending-input limit cannot mask the timeout.
      const owner = await read('you')
      const graphics = await page.evaluateHandle(() =>
        document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context'))
      const path = '**/race/input?map=sunwell'
      let held
      await page.route(path, route => { held = route }, { times: 1 })
      try {
        await page.waitForRequest(path, {timeout: 3000})
        const start = Date.now()
        await graphics.evaluate(e => e.loseContext())
        await error.waitFor({state:'visible', timeout:3000})
        await page.waitForFunction(() => document.getElementById('status').textContent === 'Reconnecting',
          null, {timeout:8500})
        const waited = Date.now() - start
        check(waited >= 4500, 'Disconnected before the input deadline')
        await page.waitForFunction(() => document.getElementById('status').textContent === 'Live',
          null, {timeout:5000})
        check(await read('you') === owner, 'Lost the seat after an input timeout')
        report.at(-1).stalledPostMs = waited
      } finally {
        await held?.abort().catch(() => {})
        await graphics.evaluate(e => e.restoreContext())
        await graphics.dispose()
      }
      await error.waitFor({state:'hidden',timeout:6000})
    }
  }
  check(!errors.length, errors.join(', '))
  await page.goto(home.href)
  return report
}
