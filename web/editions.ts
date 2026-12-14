import type { Beat } from '../src/direction.ts'
type C = CanvasRenderingContext2D
const clamp = (v: number) => Math.max(0, Math.min(1, v)),
  ease = (v: number) => 1 - (1 - clamp(v)) ** 3
const pi = Math.PI
const serif = '"Songti SC","Noto Serif CJK SC",serif',
  block = '"PingFang SC","Microsoft YaHei",sans-serif',
  mono = 'Menlo,monospace'
type Shot = {
  c: C
  b: Beat
  frame: number
  len: number
  index: number
  amount: number
  w: number
  h: number
  accent: string
  ink: string
  age: number
  src: CanvasImageSource
  iw: number
  ih: number
  cover: boolean
}

function tools(c: C) {
  function rect(x: number, y: number, w: number, h: number, col: string) {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  function line(x: number, y: number, X: number, Y: number, s: number, col: string) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(X, Y)
    c.strokeStyle = col
    c.lineWidth = s
    c.stroke()
  }
  function text(
    txt: string,
    x: number,
    y: number,
    col: string,
    size: number,
    width: number,
    family: string,
    stroke = 0,
    weight = 800,
  ) {
    c.fillStyle = col
    c.font = weight + ' ' + size + 'px ' + family
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    const m = c.measureText(txt),
      base = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    if (stroke) {
      c.strokeStyle = col
      c.lineWidth = stroke
      c.lineJoin = 'round'
      c.strokeText(txt, x, base, width)
    }
    c.fillText(txt, x, base, width)
  }
  function circle(x: number, y: number, r: number) {
    c.beginPath()
    c.arc(x, y, r, 0, pi * 2)
  }
  return { rect, line, text, circle }
}
export function evidence(p: Shot) {
  const { c, b, w, h, index, frame: f, len, age, amount: k, accent: orange, src, iw, ih, cover } = p
  const { rect, line, text, circle } = tools(c)
  const ivory = '#fff4db',
    shade = '#071115',
    t = clamp(f / len)
  const j = index + 1
  const tail = 1 - k * ease((t - 0.92) / 0.09)
  const z = 1 + k * (0.075 * t + 0.035 * (1 - ease(f / 7)))
  const s = (cover ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih)) * z
  const dx = (w - iw * s) / 2,
    dy = (h - ih * s) / 2
  const path = b.path
  let focusX = b.x,
    focusY = b.y
  if (path) {
    const i = path.findIndex((p) => p[0] >= f)
    const a = path[i < 0 ? path.length - 1 : Math.max(0, i - 1)],
      z = path[i < 0 ? path.length - 1 : i]
    const amt = clamp((f - a[0]) / Math.max(1, z[0] - a[0]))
    focusX = a[1] + (z[1] - a[1]) * amt
    focusY = a[2] + (z[2] - a[2]) * amt
  }
  const x = dx + focusX * iw * s,
    y = dy + focusY * ih * s
  rect(0, 0, w, h, shade)
  c.save()
  c.filter = 'contrast(120%) saturate(69%) brightness(101%)'
  c.drawImage(src, dx, dy, iw * s, ih * s)
  c.restore()
  c.save()
  c.globalCompositeOperation = 'screen'
  rect(0, 0, w, h, '#00232a99')
  c.restore()
  const gradient = c.createLinearGradient(0, 0, 0, h)
  gradient.addColorStop(0, '#021317ad')
  gradient.addColorStop(0.28, '#00232811')
  gradient.addColorStop(0.58, '#02131711')
  gradient.addColorStop(1, '#010d10e8')
  c.fillStyle = gradient
  c.fillRect(0, 0, w, h)
  for (let n = 0; n < h; n += 5) rect(0, n, w, 1, '#051f2336')
  const vx = clamp(t * 2)
  if (b.role === 'clue' || b.role === 'reaction') {
    const a = 1 - k * (1 - ease((f - (index ? 10 : 2)) / 11))
    const r = (b.role === 'clue' ? 144 : 132) * (0.77 + 0.23 * a)
    const X = Math.min(w - r - 24, Math.max(r + 24, x)),
      Y = Math.min(h - r - 32, Math.max(r + 32, y))
    c.save()
    c.globalAlpha = a * tail
    circle(X, Y, r)
    c.save()
    c.clip()
    const mag = 1.48 + 0.48 * a
    c.drawImage(src, X - (x - dx) * mag, Y - (y - dy) * mag, iw * s * mag, ih * s * mag)
    c.restore()
    c.lineWidth = 5
    c.strokeStyle = '#091922c9'
    c.stroke()
    circle(X, Y, r + 5)
    c.lineWidth = 2.5
    c.strokeStyle = orange
    c.stroke()
    c.save()
    c.translate(X, Y)
    c.rotate(k * (vx * 0.6))
    for (let i = 0; i < 96; i++) {
      c.rotate(pi / 48)
      rect(r + 10, 0, i % 12 === 0 ? 19 : 6, i % 12 === 0 ? 3 : 1.5, i % 12 === 0 ? orange : ivory)
    }
    c.restore()
    for (const side of [-1, 1]) {
      line(X + side * (r - 14), Y, X + side * (r - 40), Y, 3, orange)
      line(X, Y + side * (r - 14), X, Y + side * (r - 40), 3, orange)
    }
    if (k && a < 1) rect(X - r, Y - r + 2 * r * a, r * 2, 2, orange)
    c.restore()
  }
  const m = 43
  c.save()
  c.globalAlpha = tail
  rect(m, 42, 66, 58, orange)
  text(String(j).padStart(2, '0'), m + 33, 71, shade, 37, 59, mono)
  rect(m + 66, 42, 164, 58, '#08191ee6')
  text(
    ['案发现场', '现场回溯', '关键细节', '结案'][index] ?? '线索',
    m + 148,
    70,
    ivory,
    27,
    141,
    block,
    1,
  )
  for (let i = 0; i < 27; i++)
    rect(w - m - i * 5, 52, 1 + ((i * 73) % 3), 23 + (i % 6 === 0 ? 8 : 0), ivory)
  const nums = (n: number) => String(n).padStart(2, '0')
  text(
    nums(Math.floor(f / 24 / 60)) + ':' + nums(Math.floor(f / 24) % 60) + ':' + nums(f % 24),
    w - m - 65,
    97,
    ivory,
    22,
    145,
    mono,
  )
  if (age >= 0 && b.text) {
    const chars = [...b.text],
      visible = 1 - k + k * ease((age + 1) / 10)
    const final = b.role === 'payoff'
    const size = Math.min(86, (w - 144) / chars.length),
      width = size * chars.length
    const cx = final ? w / 2 : 62 + width / 2,
      cy = h - (h > w ? 245 : 120)
    c.save()
    c.translate(cx, cy)
    c.rotate(final ? -0.048 : -0.019)
    const bar = width / 2 + 24
    if (final) {
      c.scale(1 + 0.25 * (1 - visible), 1 + 0.25 * (1 - visible))
    }
    c.beginPath()
    c.rect(-bar - 22, -90, (2 * bar + 44) * visible, 180)
    c.clip()
    if (final) {
      rect(-bar - 3, -size * 0.76, bar * 2 + 6, size * 1.52, orange)
      c.lineWidth = 2
      c.strokeStyle = shade
      c.strokeRect(-bar + 6, -size * 0.76 + 7, bar * 2 - 12, size * 1.52 - 14)
    } else {
      rect(-bar, -size * 0.72, bar * 2, size * 1.44, '#031316d9')
      rect(-bar, size * 0.68, bar * 2 * visible, 6, orange)
    }
    for (let i = 0; i < chars.length; i++) {
      const mark = i >= chars.length - 3
      text(
        chars[i],
        (i - (chars.length - 1) / 2) * size,
        -2,
        final ? shade : mark ? orange : ivory,
        size * 0.96,
        size,
        serif,
        2,
      )
    }
    c.restore()
  }
  c.restore()
}
export function stagePicture(p: Shot) {
  const { c, b, w, h, index, frame: f, len, age, amount: k, ink, accent, src, iw, ih, cover } = p
  const { rect, text, line, circle } = tools(c)
  const x = w / 2,
    y = h / 2,
    n = index % 4,
    nummer = ['I', 'II', 'III', 'IV'][n]
  const teal = '#27635c',
    cream = '#ffeacd',
    pink = '#f0aa8b',
    wine = ink
  const paper = n === 0 ? pink : n === 1 ? teal : n === 2 ? cream : wine
  const fg = n === 0 || n === 2 ? wine : cream
  const intro = 1 - k * (1 - ease((f + 1) / 12)),
    u = clamp(f / len)
  const wrap = h > w
  const bottom = n === 1 ? 148 : n === 3 ? 173 : 159
  const edge = (n === 1 ? 43 : n === 2 ? 78 : 60) + (1 - intro) * 40
  const top = n === 2 ? 106 : 93
  const innerW = w - edge * 2,
    innerH = h - top - bottom
  rect(0, 0, w, h, paper)
  // Paired rules, clipped corners and a centred label form a single printed ticket.
  const corners = (left: number, up: number, width: number, height: number, r: number) => {
    c.beginPath()
    c.moveTo(left + r, up)
    c.lineTo(left + width - r, up)
    c.arc(left + width, up, r, pi, pi / 2, true)
    c.lineTo(left + width, up + height - r)
    c.arc(left + width, up + height, r, -pi / 2, -pi, true)
    c.lineTo(left + r, up + height)
    c.arc(left, up + height, r, 0, -pi / 2, true)
    c.lineTo(left, up + r)
    c.arc(left, up, r, pi / 2, 0, true)
    c.closePath()
  }
  for (const notch of [18, 25]) {
    corners(notch, notch, w - 2 * notch, h - 2 * notch, 36 - notch * 0.6)
    c.lineWidth = notch === 18 ? 3 : 1
    c.strokeStyle = fg
    c.stroke()
  }
  const center = top + innerH / 2
  c.save()
  if (n === 3) {
    c.beginPath()
    c.ellipse(x, center, innerW / 2, innerH / 2, 0, 0, 2 * pi)
  } else if (n === 1) {
    c.beginPath()
    c.roundRect(edge, top, innerW, innerH, innerH * 0.16)
  } else corners(edge, top, innerW, innerH, 28)
  c.strokeStyle = fg
  c.lineWidth = 10
  c.stroke()
  c.lineWidth = 5
  c.strokeStyle = accent
  c.stroke()
  c.clip()
  const s = cover ? Math.max(innerW / iw, innerH / ih) : Math.min(innerW / iw, innerH / ih)
  rect(edge, top, innerW, innerH, paper)
  c.filter = 'saturate(122%) sepia(25%) contrast(103%) brightness(109%)'
  c.drawImage(src, x - (iw * s) / 2, center - (ih * s) / 2, iw * s, ih * s)
  c.filter = 'none'
  rect(0, 0, w, h, '#ffb17518')
  c.save()
  c.globalCompositeOperation = 'screen'
  rect(0, 0, w, h, '#4c1e1b4a')
  c.restore()
  if (n === 2) {
    for (let sign of [-1, 1]) {
      const pos = x + sign * innerW * 0.274
      rect(pos - 7, top, 14, innerH, fg)
      rect(pos - 4, top, 8, innerH, paper)
    }
  }
  if (n === 0 && k) {
    for (const sign of [-1, 1]) {
      const dx = (innerW / 2) * (1 - intro)
      rect(sign === -1 ? edge : w - edge - dx, top, dx, innerH, wine)
    }
  }
  c.restore()
  const eyebrow = 'C H A P T E R   ' + nummer
  text(eyebrow, x, 56, fg, 26, wrap ? 300 : 414, 'Georgia,serif', 0, 700)
  for (const sign of [-1, 1]) {
    for (const dy of [-3, 3]) line(x + sign * 163, 57 + dy, x + sign * (w * 0.35), 57 + dy, 1.5, fg)
    const xx = x + sign * w * 0.37
    c.save()
    c.translate(xx, 57)
    c.rotate(pi / 4)
    rect(-5, -5, 10, 10, fg)
    c.restore()
  }
  const y0 = h - bottom / 2 - 13
  if (b.text && age >= 0) {
    const amt = 1 - k + k * ease((age + 1) / 9)
    const size = Math.min(72, (w - 206) / Math.max(1, [...b.text].length))
    c.save()
    c.globalAlpha = amt
    text(b.text, x, y0 + 16 * (1 - amt), fg, size, w - 156, serif, 1.6, 800)
    c.restore()
  }
  if (n === 3) {
    const out = k * ease((u - 0.88) / 0.11)
    for (const sign of [-1, 1])
      for (let j = 0; j < 3; j++) {
        const cx = x + sign * (innerW * 0.43 + j * 15)
        line(cx, center - 20 - j * 10, cx, center + 20 + j * 10, 4, accent)
      }
    if (out > 0) {
      c.save()
      c.beginPath()
      c.rect(0, 0, w, h)
      c.ellipse(x, center, innerW * 0.67 * (1 - out), innerH * 0.74 * (1 - out), 0, 0, pi * 2)
      c.clip('evenodd')
      rect(edge - 8, top - 8, innerW + 16, innerH + 16, wine)
      c.restore()
      if (out > 0.65) {
        c.save()
        c.globalAlpha = (out - 0.65) / 0.35
        text('F I N', x, center, accent, 64, 220, 'Georgia,serif', 0, 600)
        c.restore()
      }
    }
  }
}
