import type { Graphic } from '../src/graphics.ts'
import { sample } from '../src/scene.ts'
import type { Media } from './media.ts'
type C = CanvasRenderingContext2D
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const ease = (n: number) => 1 - (1 - clamp(n)) ** 3
function round(c: C, x: number, y: number, w: number, h: number, r: number, fill: string) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = fill
  c.fill()
}
function glyph(c: C, g: Graphic, txt: string, w: number, size: number, color: string, ink: string) {
  const family =
    g.face === 'mono'
      ? 'Menlo,Consolas,monospace'
      : g.face === 'serif'
        ? '"Songti SC",serif'
        : '"PingFang SC","Microsoft YaHei",sans-serif'
  c.font = (g.weight ?? (g.face === 'normal' ? 550 : 900)) + ' ' + size + 'px ' + family
  c.textAlign = g.align
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const width = Math.max(c.measureText(txt).width, 1),
    k = Math.min(1, w / width)
  c.save()
  c.translate(g.align === 'left' ? -w / 2 : g.align === 'right' ? w / 2 : 0, 0)
  c.scale(k, k)
  if (g.face === 'outline') {
    c.strokeStyle = ink
    c.lineWidth = size * 0.155
    c.strokeText(txt, 0, size * 0.065)
    c.strokeText(txt, 0, 0)
  }
  if (g.face === 'ink' || g.face === 'outline') {
    c.strokeStyle = color
    c.lineWidth = size * 0.037
    c.strokeText(txt, 0, 0)
  }
  c.fillStyle = color
  c.fillText(txt, 0, 0)
  c.restore()
}
export function graphics(
  c: C,
  layers: Graphic[],
  n: number,
  media: Media | undefined,
  src: CanvasImageSource,
  iw: number,
  ih: number,
) {
  const W = c.canvas.width,
    H = c.canvas.height,
    u = Math.min(W, H) / 720
  for (const g of layers) {
    if (n < g.from || n >= g.to) continue
    const frame = n - g.from + (g.offset ?? 0),
      length = g.duration ?? g.to - g.from
    const t = clamp((frame + 1) / length),
      q = clamp((frame + 1) / g.speed),
      p = ease(q),
      after = g.out ? clamp((length - frame) / g.out) : 1
    const pos = g.path ? sample(g.path, frame) : null
    const w = W * (pos?.width ?? g.w),
      h = H * g.h * (pos ? pos.width / g.w : 1)
    const color = g.color ?? '#fff7db',
      ink = g.ink ?? '#242038',
      x = (pos?.x ?? g.x) * W,
      y = (pos?.y ?? g.y) * H
    c.save()
    c.globalAlpha = g.opacity * after
    c.translate(x, y)
    c.rotate((g.angle * Math.PI) / 180 + (pos?.angle ?? 0))
    const spring = 1 + 2.35 * (q - 1) ** 3 + 1.35 * (q - 1) ** 2
    if (g.motion === 'pop') c.scale(spring, spring)
    if (g.motion === 'slide')
      c.translate((g.x > 0.5 ? 1 : -1) * (1 - p) * (w * 0.75 + Math.min(x, W - x)), 0)
    if (g.motion === 'stamp') {
      c.globalAlpha *= Math.min(1, q * 3)
      c.scale(1 + (1 - p) * 0.65, 1 + (1 - p) * 0.65)
      c.rotate((p - 1) * 0.17)
    }
    if (g.motion === 'rise') {
      c.translate(0, (1 - p) * h * 0.65)
      c.globalAlpha *= p
    }
    if (g.motion === 'wipe') {
      c.beginPath()
      c.rect(-w / 2, -h, w * p, h * 2)
      c.clip()
    }
    if (g.motion === 'drift') {
      c.translate(0, -t * h * 0.06)
      c.scale(1 + 0.055 * t, 1 + 0.055 * t)
    }
    if (g.motion === 'tilt') {
      c.scale(spring, spring)
      c.rotate(Math.sin(t * 6.28) * 0.038)
    }
    switch (g.kind) {
      case 'paper': {
        c.fillStyle = color
        c.fillRect(-x, -y, W, H)
        c.fillStyle = ink
        c.globalAlpha *= 0.115
        const r = 1.35 * u,
          step = 24 * u
        c.beginPath()
        for (let j = -y + step / 2; j < H - y; j += step)
          for (let i = -x + step / 2; i < W - x; i += step) c.rect(i, j, 2 * r, 2 * r)
        c.fill()
        break
      }
      case 'panel': {
        round(c, -w / 2 + 4 * u, -h / 2 + 8 * u, w, h, u * 16, ink)
        round(c, -w / 2, -h / 2, w, h, u * 16, color)
        c.lineWidth = 4 * u
        c.strokeStyle = ink
        c.stroke()
        break
      }
      case 'rule': {
        round(c, -w / 2, -h / 2, g.motion === 'draw' ? w * p : w, h, h / 2, color)
        break
      }
      case 'burst': {
        const points = 16
        c.beginPath()
        for (let j = 0; j < points * 2; j++) {
          const a = (Math.PI * j) / points,
            r = j % 2 ? 0.37 : 0.5
          c.lineTo(w * r * Math.cos(a), h * r * Math.sin(a))
        }
        c.closePath()
        c.fillStyle = color
        c.fill()
        c.strokeStyle = ink
        c.lineWidth = 3 * u
        c.stroke()
        break
      }
      case 'text': {
        let txt = g.text!
        if (g.motion === 'type') txt = [...txt].slice(0, Math.ceil(q * [...txt].length)).join('')
        glyph(c, g, txt, w, h, color, ink)
        break
      }
      case 'pill': {
        round(c, -w / 2, -h / 2, w, h, h * 0.5, color)
        glyph(c, g, g.text!, w - h * 0.58, h * 0.56, ink, color)
        break
      }
      case 'image':
      case 'circle': {
        const image = media?.get(g.image!)?.image
        if (!image) throw Error('缺少图层图片 ' + g.image)
        if (g.kind === 'circle') {
          c.fillStyle = ink
          c.beginPath()
          c.arc(0, 5 * u, w * 0.51, 0, Math.PI * 2)
          c.fill()
          c.fillStyle = color
          c.beginPath()
          c.arc(0, 0, w * 0.49, 0, Math.PI * 2)
          c.fill()
          c.lineWidth = 4 * u
          c.strokeStyle = ink
          c.stroke()
          c.beginPath()
          c.arc(0, 0, w * 0.443, 0, Math.PI * 2)
          c.clip()
          c.fillStyle = '#fff6dd'
          c.fillRect(-w / 2, -w / 2, w, w)
          const side = w * (0.89 + 0.07 * ease(t * 3))
          c.drawImage(image, -side / 2, -side * 0.46, side, side)
        } else {
          const match = Math.min(w / image.width, h / image.height)
          const pw = image.width * match,
            ph = image.height * match
          c.drawImage(image, -pw / 2, -ph / 2, pw, ph)
        }
        break
      }
      case 'crop': {
        const box = g.crop!
        const sw = iw * box.w,
          sh = ih * box.h,
          k = Math.min(w / sw, h / sh)
        c.drawImage(
          src,
          iw * box.x - sw / 2,
          ih * box.y - sh / 2,
          sw,
          sh,
          (-sw * k) / 2,
          (-sh * k) / 2,
          sw * k,
          sh * k,
        )
        break
      }
      case 'focus': {
        const progress = g.motion === 'draw' ? p : 1
        c.lineCap = 'round'
        c.beginPath()
        c.ellipse(0, 0, w * 0.5, h * 0.5, -0.075, -0.3, Math.PI * 2.07 * progress - 0.3)
        c.strokeStyle = ink
        c.lineWidth = 10 * u
        c.stroke()
        c.strokeStyle = color
        c.lineWidth = 6 * u
        c.stroke()
        if (g.zoom) {
          // Use the decoded frame, before any graphics or captions have been composited.
          const fit = Math.min(W / iw, H / ih),
            cx = (x - (W - iw * fit) / 2) / fit,
            cy = (y - (H - ih * fit) / 2) / fit
          const zoom = 1.42,
            sw = (w * 0.81) / fit,
            sh = (h * 0.75) / fit
          const dw = sw * fit * zoom,
            dh = sh * fit * zoom
          const destX =
            (x > W / 2 ? -1 : 1) * Math.min(W * 0.365, Math.max(x, W - x) - dw / 2 - W * 0.055)
          const destY = (y > H / 2 ? -1 : 1) * (h * 0.95)
          if (cx - sw / 2 >= 0 && cy - sh / 2 >= 0 && cx + sw / 2 <= iw && cy + sh / 2 <= ih) {
            c.save()
            c.globalAlpha *= p
            c.translate(destX, destY)
            c.scale(0.86 + 0.14 * p, 0.86 + 0.14 * p)
            round(c, -dw / 2 - 4 * u, -dh / 2 + 2 * u, dw + 12 * u, dh + 12 * u, 12 * u, ink)
            round(c, -dw / 2 - 6 * u, -dh / 2 - 6 * u, dw + 12 * u, dh + 12 * u, 12 * u, color)
            c.beginPath()
            c.roundRect(-dw / 2, -dh / 2, dw, dh, 9 * u)
            c.clip()
            c.drawImage(src, cx - sw / 2, cy - sh / 2, sw, sh, -dw / 2, -dh / 2, dw, dh)
            c.restore()
          }
        }
        if (q > 0.6) {
          c.beginPath()
          c.moveTo(w * 0.22, h * 0.53)
          c.lineTo(w * 0.56, h * 0.28)
          c.stroke()
        }
        break
      }
      case 'rail': {
        const rows = g.points!,
          row = h / rows.length
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        for (const [i, point] of rows.entries()) {
          const y = (i + 0.5) * row - h / 2,
            l = -w / 2 + point.at * w
          round(c, -w / 2, y - row * 0.368, w, row * 0.736, 7 * u, ink)
          const active = t >= point.at
          round(c, l, y - row * 0.368, w / 2 - l, row * 0.736, 7 * u, active ? color : color + '4a')
          c.font = 'bold ' + Math.min(row * 0.42, 26 * u) + 'px "PingFang SC",sans-serif'
          c.fillStyle = active ? ink : '#e5e3ef'
          c.fillText(point.name, l + 12 * u, y, w / 2 - l - 19 * u)
        }
        const cur = (t - 0.5) * w
        c.fillStyle = '#ff5b5c'
        c.fillRect(cur - 2 * u, -h / 2 - 10 * u, 4 * u, h + 17 * u)
        c.beginPath()
        c.moveTo(cur - 9 * u, -h / 2 - 12 * u)
        c.lineTo(cur + 9 * u, -h / 2 - 12 * u)
        c.lineTo(cur, -h / 2)
        c.fill()
        break
      }
    }
    c.restore()
  }
}
