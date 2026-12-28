// Shared drawing primitives for the 640 × 320 lesson panels.
export const navy = '#0c1921'
export const white = '#f1f6f7'
export const muted = '#a4bac4'
export const lime = '#e4ff39'
export const teal = '#63ded2'

export function grid(ctx) {
  ctx.save()
  ctx.fillStyle = navy
  ctx.fillRect(0, 0, 640, 320)
  ctx.strokeStyle = '#1b303a'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = 0.5; x < 640; x += 32) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 320)
  }
  for (let y = 0.5; y < 320; y += 32) {
    ctx.moveTo(0, y)
    ctx.lineTo(640, y)
  }
  ctx.stroke()
  ctx.restore()
}

export function label(ctx, text, x, y, color = white, align = 'left', size = 18) {
  ctx.save()
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${size}px Menlo, Consolas, monospace`
  ctx.fillText(text, x, y)
  ctx.restore()
}

export function line(ctx, x1, y1, x2, y2, color = muted, width = 2, dash = []) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.setLineDash(dash)
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
  ctx.restore()
}

export function dot(ctx, x, y, color = lime, radius = 6) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
