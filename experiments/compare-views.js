// Optional Playwright CLI entry point. Run on the loopback page as described
// in docs/architecture.md. This file stays outside the server's allowlist.
async function compareViews(page) {
  return page.evaluate(async () => {
    if (location.hostname !== '127.0.0.1' || location.pathname !== '/portals.html') {
      throw Error('Open the local Switchback page before running the visibility comparison.')
    }
    const { portalRenderer } = await import('/src/portal-render.js')
    const { cells, portals } = await import('/src/course.js')
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'width:400px;height:225px;visibility:hidden;pointer-events:none'
    document.body.append(canvas)
    let views = 0
    const masks = new Set()
    try {
      const render = portalRenderer(canvas)
      const gl = canvas.getContext('webgl2')
      function check(x, z, yaw, pitch = 0, y = 0) {
        const culling = views % 2 === 0
        const { difference, view, drawn, triangles, total } = render({x,y,z}, {yaw,pitch}, culling, true)
        const mask = cells.filter((_,i) => view[i]).map(c => c.id).join('')
        const error = gl.getError()
        const wrongDraws = drawn.some((v,i) => v !== (!culling || view[i])) ||
          triangles <= 0 || (triangles === total) !== drawn.every(Boolean)
        if (error || gl.isContextLost() || wrongDraws || difference !== 0) {
          throw Error(JSON.stringify({ x, y, z, yaw, pitch, mask, culling, triangles, total, difference, error,
            width: canvas.width, height: canvas.height }))
        }
        masks.add(mask)
        views++
      }

      // Approach all four thresholds from both sides, including the plane.
      for (const p of portals) {
        const alongZ = p.axis === 'z'
        const facing = alongZ ? 0 : Math.PI/2
        for (const d of [-.35, -.047, -.002, 0, .002, .047, .35]) {
          for (const a of [-1.25, 0, 1.25]) {
            const across = (p.lo + p.hi)/2 + a
            const x = alongZ ? across : p.at + d, z = alongZ ? p.at + d : across
            for (const turn of [0, Math.PI, Math.PI/2]) check(x, z, facing + turn, .12*a)
          }
        }
      }

      // Reproducible walkable positions, including jump heights and steep pitch.
      let seed = 5
      const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
      for (const [w,h] of [[320,180], [240,320], [430,150]]) {
        canvas.style.width = w + 'px'
        canvas.style.height = h + 'px'
        for (const cell of cells) {
          for (let i = 0; i < 32; i++) {
            const x = cell.x0 + .34 + (cell.x1 - cell.x0 - .68)*random()
            const z = cell.z0 + .34 + (cell.z1 - cell.z0 - .68)*random()
            check(x, z, random()*2*Math.PI, random()*2.96 - 1.48, random()*1.16)
          }
        }
      }

      // Graze the two jambs from each room, then replay the pitched peek.
      canvas.style.width = '640px'
      canvas.style.height = '360px'
      for (const side of [-1,1]) {
        for (const pitch of [-.61, -.075, 0, .35, .74]) {
          for (const d of [-.04, -.002, -1e-5, -1e-7, 0, 1e-7, 1e-5, .002, .04]) {
            const offset = side*(2.4 + d), angle = side*.82
            check(offset, 5, -angle, pitch)
            check(offset, -1, Math.PI + angle, pitch)
            check(5, -6 + offset, Math.PI/2 - angle, pitch)
            check(11, -6 + offset, -Math.PI/2 + angle, pitch)
          }
        }
      }
      for (const x of [2.9664, 2.89]) check(x, 5.6452, -.425, -.075)
      return { matchingViews: views, distinctMasks: masks.size }
    } finally {
      canvas.remove()
    }
  })
}
