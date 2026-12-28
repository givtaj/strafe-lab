// In a fresh browser session, follow the same links as a player on Pages
// or loopback. Never follow the link to the Mac launcher.
async function checkGuide(page) {
  const url = new URL(page.url())
  const site = url.pathname === '/strafe-lab/guide.html'
  const local = url.hostname === '127.0.0.1'
  const allowed = site && (local || url.origin === 'https://givtaj.github.io')
  if (!allowed && !(local && url.pathname === '/guide.html')) {
    throw Error('Open the Strafe Lab guide on Pages or loopback first')
  }
  const base = new URL('./', url)
  const check = (ok, message) => { if (!ok) throw Error(message) }
  const errors = [], external = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', request => {
    const target = new URL(request.url())
    if (target.protocol === 'data:') return
    if (target.origin !== url.origin || !target.pathname.startsWith(base.pathname)) external.push(target.origin)
    if (site && request.method() !== 'GET') errors.push('Unexpected request on static site')
  })
  const key = page.keyboard
  const states = () => page.locator('.caption span').allTextContents()
  const guide = page.locator('header a[href="guide.html"]:visible')
  const widths = [320,390,800,1024,1440]
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    await page.reload()
    await page.locator('#offset').waitFor()
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'Guide overflow at ' + width)
    check(await page.locator('.experiment').count() === 6, 'Incomplete guide')
  }
  check((await states()).join() === 'Hidden,Visible', 'Unexpected initial sightlines')
  await key.press('a')
  check((await states()).join() === 'Visible,Visible', 'Expected both centres at 1.55 m')
  for (let i=0; i<5; i++) await key.press('d')
  await page.locator('.start').click()
  await page.locator('.metric').first().waitFor()
  check(await page.locator('#parameter').inputValue() === '1.8', 'Lost the offset on entry')
  await page.locator('#match').check()
  const paired = await page.locator('.metric').allTextContents()
  check(paired.length === 2 && paired.every(t => t.includes('Centre hidden')), 'Unequal matched sightlines')
  await page.locator('#reset').click()
  check(await page.locator('#parameter').inputValue() === '0.45', 'Reset kept the preview value')
  for (const lesson of ['steering','latency','rounds','agents','doorways']) {
    await page.locator('nav a[href="#' + lesson + '"]').click()
    await page.locator('nav [aria-current][href="#' + lesson + '"]').waitFor()
    const slider = page.locator('#parameter')
    await slider.focus()
    for (const edge of ['Home','End']) {
      await key.press(edge)
      check(await slider.evaluate((node, end) => node.valueAsNumber === Number(end ? node.max : node.min),
        edge === 'End'), 'Slider limit in ' + lesson)
    }
  }
  await guide.click()
  const paths = ['/', '/portals.html', '/?triggers', '/prediction.html', '/match.html', '/match.html?map=updraft']
  for (const [i,path] of paths.entries()) {
    await page.locator('.experiment').nth(i).click()
    await page.waitForLoadState('load')
    check(page.url() === new URL('.' + path, base).href, 'Wrong destination for ' + path)
    if (path.startsWith('/match')) {
      await page.waitForFunction(() => document.getElementById('status').textContent === 'Live', null, {timeout: 5000})
      const room = await page.locator('#room-name').textContent()
      check(room.includes('worker') === site, 'Wrong race host on ' + path)
    }
    check(await page.locator('#error').isHidden(), 'Error on ' + path)
    await guide.click()
    await page.locator('#offset').waitFor()
  }
  const expected = site ? 'play.html' : 'http://127.0.0.1:41790/'
  check(await page.locator('aside a').getAttribute('href') === expected, 'Guide footer link')
  await page.locator('.play').click()
  await page.waitForLoadState('load')
  const menu = page.locator('summary')
  await menu.focus()
  await key.press('Space')
  check(await page.locator('#shortcuts[open] a').count() === 6, 'Keyboard shortcuts menu')
  await key.press('Escape')
  check(await page.locator('#shortcuts[open]').count() === 0, 'Escape left menu open')
  check(await page.locator('#timer').textContent() === '00:00.000', 'A menu key started the run')
  await key.down('w')
  try {
    await key.press('Space')
    await page.waitForFunction(() => document.getElementById('state').textContent === 'Rising', null, { timeout: 1500 })
    check(await page.locator('#shortcuts[open]').count() === 0, 'Jump reopened menu')
  } finally { await key.up('w') }
  await key.press('r')
  await menu.click()
  await page.locator('#shortcuts a[href="portals.html"]').click()
  await guide.click()
  check(!external.length && !errors.length, JSON.stringify({ external, errors }))
  return { widths, paired, paths, errors, external }
}
