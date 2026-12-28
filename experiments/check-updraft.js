// Playwright CLI run-code --filename experiments/check-updraft.js
// Start at /match.html?map=updraft on an otherwise unused loopback server.
// Only read the public instruments and use a player's controls.
async function checkUpdraft(page) {
  if (!await page.evaluate(() => location.hostname === '127.0.0.1' &&
    location.pathname === '/match.html' && new URLSearchParams(location.search).get('map') === 'updraft')) {
    throw Error('Open the local Updraft arena first')
  }
  const check = (ok,message) => { if (!ok) throw Error(message) }
  const text = (p,id) => p.locator('#' + id).textContent()
  const wait = (p,id,value) => p.waitForFunction(([key,expected]) =>
    document.getElementById(key)?.textContent === expected,[id,value],{ timeout:13000 })
  const read = () => page.evaluate(() => Object.fromEntries([
    'status','gate','height','received-height','score','local-pos','your-lag','their-lag','their-time',
    'gap','correction','commands-title','loss-count','coach-title',
  ].map(id => [id,document.getElementById(id).textContent])))
  const k = page.keyboard
  const report = {}
  await page.setViewportSize({ width:1280, height:720 })
  await page.reload()
  await wait(page,'status','Live')
  await wait(page,'their-time','Waiting')
  await k.press('r')
  await wait(page,'score','0.000 s')
  await wait(page,'gate','01 · Span')
  const opened = page.context().waitForEvent('page',{ timeout:5000 })
  await page.locator('#open').click()
  const b = await opened
  try {
    await b.setViewportSize({ width:1000, height:650 })
    await wait(b,'status','Live')
    check(b.url() === page.url(),'Tab opened on a different map')
    const seat = await text(page,'you')
    check(seat !== await text(b,'you'),'Both tabs have the same seat')
    await b.keyboard.press('1')
    await b.keyboard.press('t')
    await wait(b,'your-time','Strafe drill')
    await page.bringToFront()
    for (const key of ['5','j','l','v']) await k.press(key)
    await wait(page,'your-lag','600 ms')
    await wait(page,'their-lag','0 ms')
    await wait(page,'their-time','Strafe drill')
    await page.waitForFunction(() => parseInt(document.getElementById('loss-count').textContent) > 0)

    async function launch(key,y,goal,height) {
      await k.down(key)
      await page.waitForFunction(h =>
        parseFloat(document.getElementById('height').textContent.slice(2)) >= h,y,{ timeout:5000 })
      await k.up(key)
      const takeoff = await read()
      check(takeoff.gap !== 'Gap 0.00 m','No prediction lead on launch')
      check(takeoff.height !== takeoff['received-height'],'Both cameras left the pad together')
      await wait(page,'coach-title','Predicted landing')
      check((await text(page,'route-action')).includes('Awaiting server'),'Missing landing cue')
      await wait(page,'gate',goal)
      await wait(page,'height',height)
      await wait(page,'received-height',height)
      await wait(page,'gap','Gap 0.00 m')
      return [takeoff['received-height'],takeoff.height,takeoff.gap,await text(page,'height')]
    }
    report.span = await launch('w',.5,'02 · East','Y 3.60 m')
    report.east = await launch('d',4,'03 · West','Y 7.20 m')
    await k.down('Shift')
    await k.down('a')
    await page.waitForFunction(() => !document.getElementById('route-cue').hidden &&
      document.getElementById('route-action').textContent === 'Jump now',null,{ timeout:3700 })
    await k.press('Space')
    await page.waitForFunction(() => parseFloat(document.getElementById('local-pos').textContent) < -7,
      null,{ timeout:3500 })
    await k.up('a')
    await k.up('Shift')
    await wait(page,'gate','Finish')
    await wait(page,'gap','Gap 0.00 m')
    report.west = await read()
    check(report.west.height === 'Y 7.20 m','Finish at the wrong height')
    await b.bringToFront()
    await wait(b,'their-time',report.west.score)
    await wait(b,'peer-pos',report.west['local-pos'])
    report.observed = [await text(b,'their-time'),await text(b,'peer-pos')]
    await page.bringToFront()
    await k.press('v')
    await k.press('g')
    if (await text(page,'block-label') === 'Close shortcut') await k.press('b')
    await wait(page,'block-label','Open shortcut')
    await wait(page,'track','Bot Y ⇄')
    await wait(page,'target','To Launch')
    await page.waitForFunction(() => document.getElementById('target').textContent !== 'To Launch')
    // Catch an airborne bot and inspect a fractional tick in the last
    // snapshot interval. The server and second player keep running.
    await page.waitForTimeout(285)
    await k.press('f')
    await page.locator('#scrub').press('End')
    for (let i=0; i<15; i++) await page.locator('#scrub').press('ArrowLeft')
    await page.waitForFunction(() => {
      const math = document.getElementById('math').textContent
      const [a,b,pct,y] = math.match(/[\d.]+/g)?.map(Number) ?? []
      return pct > 0 && pct < 100 && y > Math.min(a,b) && y < Math.max(a,b) &&
        Math.abs(y - (a + (b-a)*pct/100)) < .02
    },null,{ timeout:2000 })
    report.blend = await text(page,'math')
    await k.press('f')
    await k.press('b')
    await wait(page,'block-label','Close shortcut')
    await b.bringToFront()
    await wait(b,'block-label','Close shortcut')
    await b.keyboard.press('b')
    await page.bringToFront()
    await wait(page,'block-label','Open shortcut')
    await page.reload()
    await wait(page,'status','Live')
    await wait(page,'you',seat)
    await wait(page,'gate','Finish')
    await wait(page,'score',report.west.score)
    await wait(page,'local-pos',report.west['local-pos'])
    report.resumed = await text(page,'your-time')
    // Both seats are in use. A quick round trip through Sunwell must
    // reclaim this tab's seat instead of waiting for its own expiry.
    await page.locator('#change-map').click()
    await wait(page,'map-title','Two runners')
    await wait(page,'status','Live')
    await page.locator('#change-map').click()
    await wait(page,'map-title','Updraft')
    await wait(page,'status','Live')
    await wait(page,'you',seat)
    await wait(page,'their-time','Strafe drill')
    await wait(page,'score',report.west.score)
    await wait(page,'local-pos',report.west['local-pos'])
    report.returned = await text(page,'you')
    return report
  } catch (error) {
    throw Error(error.message + ' ' + JSON.stringify({ report, current:await read() }))
  } finally {
    for (const key of ['w','d','a','Shift']) await k.up(key)
    await b.close()
  }
}
