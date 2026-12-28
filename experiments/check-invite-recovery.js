// Run on a fresh play.html with the two loopback services from the
// architecture guide. Only interrupt the guest socket this check opens.
async function checkInviteRecovery(page) {
  const base = 'http://127.0.0.1:4189/strafe-lab/play.html'
  if (page.url() !== base) throw Error('Open the local invite picker first')
  const browser = page.context().browser()
  const host = await browser.newContext(), guest = await browser.newContext()
  const check = (v,reason) => { if (!v) throw Error(reason) }
  const errors = [], result = {}
  let connections = 0, drop
  try {
    await guest.routeWebSocket('ws://127.0.0.1:8787/v1/play',client => {
      const room = client.connectToServer()
      connections++
      drop = () => Promise.all([client.close({ code:1001 }),room.close({ code:1001 })])
    })
    const a = await host.newPage(), b = await guest.newPage()
    for (const p of [a,b]) {
      p.setDefaultTimeout(7500)
      p.on('pageerror',e=>errors.push(e.message))
      p.on('console',e=>{ if (e.type()==='error') errors.push(e.text()) })
    }
    // Keep the entry module in flight as it can be on a cold public visit.
    // A visible Create button before the handlers attach would lose a click.
    let resume
    const loading = new Promise(resolve => { resume = resolve })
    await a.route('**/src/play.js*',async route => {
      await loading
      await route.continue()
    },{ times:1 })
    await a.goto(base,{ waitUntil:'commit' })
    try {
      await a.locator('#loading').waitFor()
      check(await a.locator('#choose').isHidden(),'Early match controls')
    } finally { resume() }
    await a.locator('#create').waitFor()
    result.coldStart = await a.locator('#loading').isHidden()
    check(result.coldStart,'Loading message stayed visible')
    for (let i=0; i<4; i++) {
      for (const mode of ['sunwell','updraft','relay']) {
        await a.locator('[data-mode="'+mode+'"]').click()
        check(!await a.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError()),
          'WebGL error switching to '+mode)
      }
    }
    await a.locator('#create').click()
    await a.locator('#room').waitFor()
    await b.goto(await a.locator('#address').inputValue())
    await b.locator('#ready').click()
    await a.locator('#ready').click()
    await b.locator('#announce').filter({ hasText:'Go!' }).waitFor()
    await b.keyboard.down('w')
    await b.keyboard.down('f')
    const moving = p => p.waitForFunction(()=>parseFloat(document.getElementById('speed').textContent)>4)
    const stopped = p => p.waitForFunction(()=>parseFloat(document.getElementById('speed').textContent)===0)
    await moving(b)
    await drop()
    await a.locator('#title').filter({ hasText:'Match paused' }).waitFor()
    await b.keyboard.up('w')
    await b.keyboard.up('f')
    await b.locator('#hud').waitFor()
    check(connections===2,'Unexpected reconnect count')
    result.connections = connections
    await stopped(b)
    result.seat = await b.locator('#scores .me').innerText()
    check(result.seat.startsWith('P2'),'Guest did not return to P2')
    const ext = await a.evaluateHandle(() =>
      document.getElementById('world').getContext('webgl2').getExtension('WEBGL_lose_context'))
    await a.keyboard.down('d')
    await moving(a)
    await ext.evaluate(e=>e.loseContext())
    await a.locator('#error').waitFor()
    await a.keyboard.up('d')
    await a.keyboard.press('Space')
    await ext.evaluate(e=>e.restoreContext())
    await a.locator('#error').waitFor({ state:'hidden' })
    await stopped(a)
    await a.keyboard.down('w')
    await moving(a)
    await a.keyboard.up('w')
    await stopped(a)
    result.graphics = await a.evaluate(()=>!document.getElementById('world').getContext('webgl2').isContextLost())
    check(result.graphics,'Lost context')
    await b.locator('#toolbar .leave').click()
    await a.locator('#room .leave').click()
    check(!errors.length,errors.join(', '))
    return result
  } finally {
    await host.close()
    await guest.close()
  }
}
