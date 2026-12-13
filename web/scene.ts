import type { Pose, Scene } from '../src/scene.ts'

export function drawSubject(
  ctx: CanvasRenderingContext2D,
  s: Scene,
  image: ImageBitmap,
  p: Pose,
  alpha: number,
  w: number,
  h: number,
) {
  if (alpha <= 0) return
  const width = w * p.width,
    height = (width * image.height) / image.width,
    x = -width / 2,
    y = -height / 2
  const corner = s.form.corner * Math.min(width, height)
  ctx.save()
  ctx.translate(w * p.x, h * p.y)
  ctx.rotate(p.angle)
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, corner)
  ctx.clip()
  ctx.drawImage(image, x, y, width, height)
  if (s.form.finish === 'gloss') {
    const g = ctx.createLinearGradient(x, y, -x, -y)
    g.addColorStop(0, '#ffffff55')
    g.addColorStop(0.48, '#ffffff00')
    g.addColorStop(0.49, '#ffffff36')
    g.addColorStop(1, '#ffffff00')
    ctx.fillStyle = g
    ctx.fillRect(x, y, width, height)
  } else if (s.form.finish === 'paper') {
    ctx.lineWidth = Math.min(width, height) * 0.09
    ctx.strokeStyle = '#fff8eb'
    ctx.stroke()
  }
  ctx.restore()
}
