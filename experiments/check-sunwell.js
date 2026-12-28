// Start on Sunwell. Use only keyboard and mouse controls and read the HUD.
// A browser run has variable input timing. The 666-tick reference is in test/route.test.js.
async function checkSunwell(page) {
  const local = new URL(page.url())
  if (local.hostname !== '127.0.0.1' || local.pathname !== '/' || local.search) {
    throw Error('Open the loopback Sunwell page first')
  }
  const check = (ok, message) => { if (!ok) throw Error(message) }
  const text = id => page.locator('#' + id).textContent()
  const wait = (id, value) => page.waitForFunction(([target, expected]) =>
    document.getElementById(target).textContent === expected, [id, value], {timeout: 5000})
  const reach = (axis, limit, sign = -1) => page.waitForFunction(([index, end, direction]) => {
    const xyz = document.getElementById('pos').textContent.trim().split(/\s+/).map(Number)
    return xyz[index] * direction >= end * direction
  }, [axis, limit, sign], {timeout: 4500})
  const key = page.keyboard
  const report = {}
  await page.setViewportSize({width:1280, height:720})
  await page.reload()
  await wait('speed','0.00')
  await key.press('h')
  check(await page.locator('#telemetry').isHidden(), 'Telemetry toggle')
  await key.press('h')
  await key.press('b')
  await wait('visited','1 / 8')
  await wait('candidates','5 / 24')
  const heading = () => page.locator('#arrow').getAttribute('transform')
  const start = await heading()
  await page.mouse.move(600,300)
  await page.mouse.down()
  await page.mouse.move(680,330,{steps:5})
  await page.mouse.up()
  check(await heading() !== start, 'Drag look')
  await key.press('r')
  await wait('timer','00:00.000')
  // Withhold the movement keyup until after the player has coasted to a stop.
  // A wall would also stop the player, so check the position as well as speed.
  await key.down('d')
  try {
    await reach(0, .3, 1)
    await key.press('Meta')
    await wait('speed','0.00')
    report.shortcutStopX = parseFloat(await text('pos'))
    check(report.shortcutStopX >= .3 && report.shortcutStopX < 10, 'Movement stuck after Command')
  } finally { await key.up('d') }
  await key.press('r')
  await wait('timer','00:00.000')
  try {
    await key.down('ArrowLeft')
    await page.waitForFunction(before => document.getElementById('arrow').getAttribute('transform') !== before, start)
    await key.up('ArrowLeft')
    await key.press('r')
    await key.down('w')
    await reach(2,8.5)
    await key.press('Space')
    for (const phase of ['Rising','Falling','Grounded']) await wait('state',phase)
    await reach(2,-6.18)
    await wait('goal','Gate 02')
    await wait('visited','2 / 8')
    await wait('candidates','10 / 24')
    report.wall = await text('pos')
    await key.press('Escape')
    await key.up('w')
    const frozen = await text('tick')
    await key.press('b')
    await page.setViewportSize({width:1150,height:730})
    await page.waitForTimeout(160)
    check(await text('tick') === frozen, 'Pause advanced on resize or map toggle')
    const reticle = await page.locator('.reticle').boundingBox()
    check(Math.abs(reticle.x + reticle.width/2 - 575) < 1 &&
      Math.abs(reticle.y + reticle.height/2 - 365) < 1, 'Reticle moved on resize')

    await key.press('r')
    await wait('timer','00:00.000')
    await key.down('w')
    await reach(2,0)
    await key.down('a')
    await reach(0,-3.5)
    await key.up('a')
    await reach(2,-5.7)
    await key.press('Space')
    await reach(2,-14.1)
    await key.down('d')
    await reach(0,-.9,1)
    await key.up('d')
    await reach(2,-20.5)
    await key.press('Space')
    await reach(2,-24.3)
    await key.down('d')
    await reach(0,3.4,1)
    await key.up('d')
    await wait('goal','Complete')
    report.finish = await text('timer')
    await reach(2,-31.2)
    check(await text('timer') === report.finish, 'Finish time changed')
  } finally {
    for (const button of ['w','a','d','ArrowLeft']) await key.up(button)
  }
  await key.press('r')
  await wait('goal','Gate 01')
  await wait('timer','00:00.000')
  return report
}
