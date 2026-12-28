// Playwright CLI. Open the built site's play.html?check=relay, sunwell
// or updraft. This creates a fresh room, never joins an existing invite.
async function checkInvites(page) {
  const url = new URL(page.url()), mode = url.searchParams.get('check')
  if (!['http://127.0.0.1:4189','https://givtaj.github.io'].includes(url.origin) ||
      url.pathname !== '/strafe-lab/play.html' || url.hash ||
      !['relay','sunwell','updraft'].includes(mode)) throw Error('Open the invite smoke test URL first')
  const browser = page.context().browser()
  const check = (v,reason) => { if (!v) throw Error(reason) }
  const contexts = [], errors = [], result = { mode }
  const text = (p,id) => p.locator('#'+id).innerText()
  const wait = (p,id,part) => p.locator('#'+id).filter({ hasText:part }).waitFor()
  const click = (p,id) => p.locator('#'+id).click()
  async function tab() {
    const context = await browser.newContext({ viewport:{ width:1152,height:720 } })
    contexts.push(context)
    const p = await context.newPage()
    p.setDefaultTimeout(10000)
    p.on('pageerror',error => errors.push(error.message))
    p.on('console',message => { if (message.type() === 'error') errors.push(message.text()) })
    return p
  }

  async function cross(p) {
    const k = p.keyboard
    const reach = async (key,axis,value,sign) => {
      await k.down(key)
      await p.waitForFunction(([axis,value,sign]) => {
        const xyz = document.getElementById('net').textContent.split('XYZ')[1]
        return xyz && (Number(xyz.trim().split(/\s+/)[axis])-value)*sign >= 0
      },[axis,value,sign])
      await k.up(key)
    }
    await k.press('n')
    await wait(p,'announce','Go!')
    if (mode === 'sunwell') {
      await reach('w',2,-3.1,-1)
      await reach('a',0,-4.1,-1)
      await reach('w',2,-16.45,-1)
      await reach('d',0,-.82,1)
      await reach('w',2,-24.18,-1)
      await reach('d',0,3,1)
      await k.down('w')
      await wait(p,'value','3/3')
      await k.up('w')
    } else {
      await reach('w',1,.33,1)
      await wait(p,'value','1/3')
      await reach('d',1,4,1)
      await wait(p,'value','2/3')
      await k.down('a')
      await wait(p,'cue','Jump now')
      await k.press('Space')
      await wait(p,'value','3/3')
      await k.up('a')
    }
    return text(p,'announce')
  }

  try {
    const a = await tab(), b = await tab()
    await a.goto(new URL('./',url).href)
    await a.getByRole('link',{ name:'Play a friend' }).click()
    await a.locator('[data-mode="'+mode+'"]').click()
    check((await text(a,'map')).toLowerCase() === mode,'Missed match selection')
    await click(a,'create')
    await wait(a,'status','link')
    const invite = await a.locator('#address').inputValue()
    check(invite === a.url() && invite.startsWith(url.origin+url.pathname+'#'),'Wrong invite URL')
    await b.goto(invite)
    await wait(b,'title','Ready up')
    check((await text(b,'map')).toLowerCase() === mode,'Guest joined the wrong match')
    check((await text(a,'lineup')).includes('P1') && (await text(b,'lineup')).includes('P2'),'Missing seats')
    for (const [i,p] of [a,b].entries()) {
      check((await p.locator('#lineup li').nth(i).innerText()).includes('You'),'Same player in both browsers')
    }
    if (mode === 'relay') {
      const c = await tab()
      await c.goto(invite)
      await wait(c,'message','Room full')
      result.full = true
      await c.close()
    }
    await click(a,'ready')
    await wait(b,'lineup','Ready')
    await click(b,'ready')
    await Promise.all([a,b].map(p=>p.locator('#hud').waitFor()))
    if (mode !== 'relay') {
      result.finish = await Promise.all([cross(a),cross(b)])
      await Promise.all([a,b].map(p=>wait(p,'ready','Rematch')))
      const scores = async p => p.locator('#lineup li b').allTextContents()
      const times = await scores(a)
      check(times.length === 4 && times.every(t=>/^\d+\.\d{3}s$/.test(t)),'Unfinished race')
      check(times.join() === (await scores(b)).join(),'Different standings')
      result.standings = times
      await click(a,'ready')
      await click(b,'ready')
      await Promise.all([a,b].map(p=>wait(p,'value','0/3')))
      result.rematch = true
    } else {
      // Hold fire after deliberately dragging the view onto the opposite
      // spawn. Releasing the button after a drag must not capture the mouse.
      await a.mouse.move(500,360)
      await a.mouse.down()
      await a.mouse.move(539,360,{ steps:5 })
      await a.mouse.up()
      await a.keyboard.down('f')
      await wait(a,'feedback','Frag')
      await a.keyboard.up('f')
      await wait(b,'announce','Respawn')
      await wait(b,'value','100')
      result.frag = await text(b,'scores')
      await b.reload()
      await b.locator('#hud').waitFor()
      check((await b.locator('#scores .me').innerText()).includes('P2'),'Reload lost seat')
      await a.keyboard.press('n')
      await a.keyboard.down('w')
      await a.waitForFunction(() => parseFloat(document.getElementById('speed').textContent)>4)
      await a.evaluate(()=>window.dispatchEvent(new Event('blur')))
      await a.keyboard.up('w')
      await wait(a,'speed','0.0 m/s')
      result.brake = await text(a,'net')
    }
    await a.locator('#toolbar .leave').click()
    await b.locator('#room .leave').click()
    check(!errors.length,errors.join(', '))
    return result
  } finally {
    for (const context of contexts) await context.close()
  }
}
