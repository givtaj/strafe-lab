// Run from a fresh Playwright CLI session against an otherwise unused local
// server. Use the same buttons, keyboard controls and HTTP path as a player.
async function checkMatch(page) {
  const local = await page.evaluate(() => location.hostname === '127.0.0.1' &&
    location.pathname === '/match.html')
  if (!local) throw Error('Open Two runners on a fresh loopback server first')
  const text = (p,id) => p.locator('#' + id).textContent()
  const wait = (p, id, value) => p.waitForFunction(([key,expected]) =>
    document.getElementById(key).textContent === expected, [id,value], { timeout: 5000 })
  const check = (ok, message) => { if (!ok) throw Error(message) }
  const read = async p => p.evaluate(() => Object.fromEntries(
    ['input','wait','pending','gap','local-pos','peer-pos','their-time','interval','loss-count','holds','score']
      .map(id => [id, document.getElementById(id).textContent])))
  await page.setViewportSize({ width: 1280, height: 720 })
  await wait(page,'status','Live')
  await wait(page,'their-time','Waiting')
  const opened = page.context().waitForEvent('page', { timeout: 5000 })
  await page.locator('#open').click()
  const second = await opened
  const report = {}
  try {
    await second.setViewportSize({ width: 1280, height: 720 })
    await wait(second,'status','Live')
    check((await text(page,'you')) !== (await text(second,'you')), 'Shared seat')
    await second.keyboard.press('5')
    await wait(second,'your-lag','600 ms')
    await page.bringToFront()
    await page.keyboard.press('1')
    await wait(page,'your-lag','0 ms')
    await wait(page,'their-lag','600 ms')
    await second.bringToFront()
    await wait(second,'their-lag','0 ms')
    await second.waitForFunction(() => parseInt(document.getElementById('pending').textContent) >= 70)
    const start = await read(second)
    await second.keyboard.down('Shift')
    await second.keyboard.down('w')
    try {
      await second.waitForFunction(() =>
        Number(document.getElementById('local-pos').textContent.trim().split(/\s+/)[1]) < 7.8,
      null, { timeout: 3500 })
      report.moving = await read(second)
    } finally {
      await second.keyboard.up('w')
      await second.keyboard.up('Shift')
    }
    check(report.moving.gap !== 'Gap 0.00 m', 'Expected the predicted camera to lead')
    await wait(second,'gap','Gap 0.00 m')
    report.settled = await read(second)
    check(start['local-pos'] !== report.settled['local-pos'], 'No movement')
    await page.bringToFront()
    await wait(page,'peer-pos',report.settled['local-pos'])
    report.observed = await read(page)

    await second.bringToFront()
    const original = await text(second,'you')
    await second.reload()
    await wait(second,'status','Live')
    await wait(second,'you',original)
    await wait(second,'local-pos',report.settled['local-pos'])
    await second.keyboard.press('t')
    await wait(second,'your-time','Strafe drill')
    await page.bringToFront()
    await wait(page,'their-time','Strafe drill')
    await page.keyboard.press('3')
    await wait(page,'your-lag','200 ms')
    await page.keyboard.press('v')
    await page.waitForFunction(() => !document.getElementById('peer-pos').textContent.includes('—'))
    await page.keyboard.press('x')
    await wait(page,'track',original.slice(0,2) + ' X ⇄')
    await page.keyboard.press('c')
    check(await page.locator('#buffer').inputValue() === '150', 'Buffer shortcut did not cycle')
    // Allow a full 300 ms of matching generation history before scrubbing.
    const first = parseInt((await text(page,'input')).slice(7))
    await page.waitForFunction(n => parseInt(document.getElementById('input').textContent.slice(7)) > n + 96, first)
    await page.keyboard.press('f')
    await page.locator('#scrub').waitFor({ timeout: 3000 })
    await page.keyboard.press('c')
    check(await page.locator('#buffer').inputValue() === '150', 'Buffer changed during replay')
    await page.waitForFunction(() => document.getElementById('math').textContent.includes('% = '),
      null, { timeout: 1800 })
    const frozen = await text(page,'input')

    // In the same animation frame as the draw, compare both halves of
    // the real GL buffer. Use colour counts as well as a weighted sum.
    async function pixels(key) {
      await page.locator('#scrub').press(key)
      return page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => {
        const canvas = document.getElementById('world')
        const gl = canvas.getContext('webgl2')
        const { width, height } = canvas
        const bytes = new Uint8Array(width * height * 4)
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
        const sides = [0,1].map(() => ({ player: 0, bot: 0, sum: 0 }))
        for (let i=0; i<width*height; i++) {
          const side = sides[i % width < Math.floor(width / 2) ? 0 : 1]
          const r = bytes[i*4], g = bytes[i*4+1], b = bytes[i*4+2]
          if (r<65 && g>185 && b>165) side.player++
          if (r>237 && g>113 && g<183 && b<83) side.bot++
          side.sum += ((r*256+g)*256+b)*(i%37)
        }
        resolve({ sides, error: gl.getError() })
      })))
    }
    const before = await pixels('Home'), end = await pixels('End'), restore = await pixels('Home')
    check(!before.error && !end.error && !restore.error, 'WebGL readback failed')
    check(before.sides[0].sum === end.sides[0].sum, 'Raw camera moved during replay')
    check(before.sides[1].sum !== end.sides[1].sum, 'Interpolation replay did not move')
    check(JSON.stringify(before) === JSON.stringify(restore), 'Could not restore the replay')
    check(before.sides[1].player && end.sides[1].player, 'Partner missing from scene')
    report.pixels = { before, end }
    await second.bringToFront()
    await second.keyboard.press('b')
    await wait(second,'plans','1 replan')
    await page.bringToFront()
    check(await text(page,'input') === frozen, 'Local inspection advanced')
    await page.keyboard.press('f')
    await wait(page,'plans','1 replan')
    await page.keyboard.press('g')
    await page.keyboard.press('j')
    await page.keyboard.press('l')
    await page.locator('#buffer').selectOption('50')
    await page.waitForFunction(() => parseInt(document.getElementById('loss-count').textContent) > 0,
      null, { timeout: 4000 })
    report.noisy = await read(page)
    await page.locator('#buffer').selectOption('150')
    await wait(page,'target','To Arch')
    await page.waitForFunction(() => parseFloat(document.getElementById('travel').textContent.slice(5)) > 2,
      null, { timeout: 7000 })
    report.detour = await text(page,'travel')
    await page.keyboard.press('i')
    await wait(page,'mix','Raw')
    await page.keyboard.press('p')
    await wait(page,'local-mode','Confirmed')
    // Reset while still moving. A partial batch sampled before R must
    // never start a second lap, even with noisy acknowledgements.
    const spawn = await text(page,'local-pos')
    await page.keyboard.down('w')
    try {
      await page.waitForFunction(() => document.getElementById('score').textContent !== '0.000 s',
        null, { timeout: 3500 })
      await page.keyboard.press('r')
      const seq = parseInt((await text(page,'input')).slice(7))
      await page.waitForFunction(n => parseInt(document.getElementById('ack').textContent.slice(5)) > n + 60,
        seq, { timeout: 3500 })
    } finally {
      await page.keyboard.up('w')
    }
    report.reset = await read(page)
    check(report.reset.score === '0.000 s' && report.reset['local-pos'] === spawn, 'Restart carried movement')
    check(report.reset['their-time'] === 'Strafe drill', 'Restart affected the other seat')
    return report
  } finally {
    await second.close()
  }
}
