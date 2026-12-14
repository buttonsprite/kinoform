import { evidence, stagePicture } from './editions.ts'
import { phase, type Beat } from '../src/direction.ts'
import type { FilmStyle } from '../src/film.ts'
type C = CanvasRenderingContext2D
const clamp = (v: number) => Math.max(0, Math.min(v, 1))
const ease = (v: number) => 1 - (1 - clamp(v)) ** 3
const burst = (v: number) => 1 + 2.6 * (clamp(v) - 1) ** 3 + 1.6 * (clamp(v) - 1) ** 2
const sans = '"PingFang SC","Microsoft Yahei",sans-serif',
  serif = '"Songti SC","Noto Serif CJK SC",serif',
  mono = 'Menlo,monospace'
const pi = Math.PI

// All composition coordinates are in a 720-high landscape frame; portrait uses
// a 720-wide safe area. No animation clock or RNG is consulted by this function.
export function directFrame(
  c: C,
  style: FilmStyle,
  b: Beat,
  frame: number,
  len: number,
  index: number,
  img: CanvasImageSource,
  iw: number,
  ih: number,
) {
  const d = style.direction!
  const time = phase(d, b, len)
  const f = frame + time.offset,
    age = frame - time.label,
    t = clamp(f / time.span),
    k = d.motion.amount
  const scale = Math.min(c.canvas.height, c.canvas.width) / 720
  const w = c.canvas.width / scale,
    h = c.canvas.height / scale,
    x = w / 2,
    y = h / 2
  const accent = style.accent,
    ink = style.ink,
    white = '#fffcf1'
  const label = b.text,
    numeral = String(index + 1).padStart(2, '0')
  const mode = d.visual
  const at = (X: number, Y: number, a: number, s: number, fn: () => void) => {
    c.save()
    c.translate(X, Y)
    c.rotate(a)
    c.scale(s, s)
    fn()
    c.restore()
  }
  function box(X: number, Y: number, W: number, H: number, color: string) {
    c.fillStyle = color
    c.fillRect(X, Y, W, H)
  }
  function poly(color: string, ...p: number[]) {
    c.beginPath()
    for (let j = 0; j < p.length; j += 2) c.lineTo(p[j], p[j + 1])
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function stroke(color: string, width: number, ...p: number[]) {
    c.beginPath()
    for (let j = 0; j < p.length; j += 2) c.lineTo(p[j], p[j + 1])
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function text(
    str: string,
    X: number,
    Y: number,
    size: number,
    color: string,
    limit = w,
    face = sans,
    border = 0,
    weight = 900,
  ) {
    c.font = weight + ' ' + size + 'px ' + face
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    const m = c.measureText(str),
      dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    if (border) {
      c.lineJoin = 'round'
      c.strokeStyle = color
      c.lineWidth = border
      c.strokeText(str, X, Y + dy, limit)
    }
    c.fillStyle = color
    c.fillText(str, X, Y + dy, limit)
  }
  function dots(X: number, Y: number, W: number, H: number, color: string) {
    c.beginPath()
    for (let j = 0; j < H; j += 10)
      for (let i = 0; i < W; i += 10) {
        const r = 2.9 * (1 - j / H)
        c.moveTo(X + i + r, Y + j)
        c.arc(X + i, Y + j, r, 0, pi * 2)
      }
    c.fillStyle = color
    c.fill()
  }
  const kind = d.motion.kind,
    pop = kind === 'bounce',
    slice = kind === 'slash'
  const enter = 1 - k * (1 - (pop ? burst((age + 1) / 7) : ease((age + 1) / (slice ? 4 : 9))))
  const zoom =
    k *
    (pop
      ? 0.07 * (1 - ease(f / 7)) + (b.role === 'reaction' ? 0.1 * ease((f - 14) / 4) : 0)
      : kind === 'scan'
        ? 0.13 * ease(t)
        : slice
          ? 0.22 * (1 - ease(f / 5)) + 0.08 * t
          : 0)
  const s =
    (style.fit === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih)) * (1 + zoom)
  const dx = x - (iw * s) / 2 + (x - b.x * w) * zoom,
    dy = y - (ih * s) / 2 + (y - b.y * h) * zoom
  const X = dx + b.x * iw * s,
    Y = dy + b.y * ih * s
  c.save()
  c.scale(scale, scale)
  if (d.edition === 2 && (mode === 'case' || mode === 'chapter')) {
    const render = mode === 'case' ? evidence : stagePicture
    render({
      c,
      b,
      frame: f,
      len: time.span,
      index,
      amount: k,
      w,
      h,
      accent,
      ink,
      age,
      src: img,
      iw,
      ih,
      cover: style.fit === 'cover',
    })
  } else {
    c.save()
    if (mode === 'rush') c.filter = 'grayscale(100%) contrast(165%) brightness(109%)'
    if (mode === 'case') c.filter = 'saturate(46%) contrast(118%) brightness(84%)'
    c.drawImage(img, dx, dy, iw * s, ih * s)
    c.restore()
    if (mode === 'comedy') {
      const punch = b.role === 'payoff' || b.role === 'reaction'
      if (b.role === 'clue' && f > 2) {
        c.save()
        c.translate(X, Y)
        c.rotate(-0.21)
        for (const [col, sw] of [
          [ink, 11],
          [accent, 6],
        ] as const) {
          c.strokeStyle = col
          c.lineWidth = sw
          c.beginPath()
          c.ellipse(0, 0, 87, 78, 0, -2, -2 + 7 * (1 - k + k * ease((f - 2) / 10)))
          c.stroke()
        }
        c.restore()
      }
      if (punch) {
        at(w * 0.75, h * 0.26, 0.25, 1 + k * (burst((f + 2) / 7) - 1), () => {
          for (let j = 0; j < 3; j++)
            at(0, 0, j * 0.49 - 0.66, 1, () => {
              poly(ink, 8, 0, 103, -22, 110, 17)
              poly(accent, 27, -1, 96, -15, 102, 10)
            })
        })
      }
      if (label && age >= 0) {
        const width = Math.min(w * 0.74, Math.max(220, [...label].length * 93)),
          yy = h - (w < h ? 250 : 143)
        at(48 + width / 2, yy, -0.075, enter, () => {
          poly(ink, -width * 0.55, 50, width * 0.53, 38, width * 0.51, 81, -width * 0.4, 75)
          poly(accent, -width * 0.54, 47, width * 0.53, 27, width * 0.49, 60, -width * 0.42, 67)
          const word = [...label]
          const mid = Math.floor(word.length / 2)
          const step = width / word.length
          for (let j = 0; j < word.length; j++) {
            const v = age - j * 0.4
            at(
              (j - (word.length - 1) / 2) * step,
              j % 2 ? 4 : -1,
              j === mid ? -0.05 : 0.019,
              1 + (j === mid ? 0.1 : 0) + k * 0.09 * Math.sin(clamp(v / 9) * pi),
              () => {
                text(word[j], 1, 7, 102, ink, step, sans, 21)
                text(word[j], 0, 0, 102, ink, step, sans, 16)
                text(
                  word[j],
                  0,
                  0,
                  102,
                  j >= mid && j !== word.length - 1 ? accent : white,
                  step,
                  sans,
                  3,
                )
              },
            )
          }
        })
      }
    } else if (mode === 'case') {
      const vignette = c.createRadialGradient(X, Y, 74, X, Y, w * 0.93)
      vignette.addColorStop(0, '#002f3b08')
      vignette.addColorStop(0.63, '#001f2eb0')
      vignette.addColorStop(1, '#040b13f9')
      c.fillStyle = vignette
      c.fillRect(0, 0, w, h)
      const gx = c.createLinearGradient(0, h - 310, 0, h)
      gx.addColorStop(0, '#01101600')
      gx.addColorStop(1, '#01090dfc')
      c.fillStyle = gx
      c.fillRect(0, h - 310, w, 310)
      const red = accent
      at(65, 56, -0.034, 1, () => {
        box(0, 0, 221, 45, red)
        text('EVIDENCE  /  ' + numeral, 110, 23, 23, '#130f10', 193, mono)
      })
      if (b.role === 'clue' || b.role === 'reaction') {
        const r = 88 + 76 * k * (1 - ease(f / 14))
        for (const i of [-1, 1])
          for (const j of [-1, 1])
            stroke(
              red,
              4,
              X + i * (r - 26),
              Y + j * r,
              X + i * r,
              Y + j * r,
              X + i * r,
              Y + j * (r - 26),
            )
        const scan = clamp(t * 2.7)
        if (k && scan < 1) {
          c.globalAlpha = 0.75 * k
          box(X - r, Y - r + 2 * r * scan, r * 2, 3, red)
          c.globalAlpha = 1
        }
      }
      if (label && age >= 0) {
        c.save()
        c.translate(67, h - (w < h ? 244 : 124))
        box(0, -57, 6, 116 * enter, red)
        c.beginPath()
        c.rect(8, -77, enter * w, 160)
        c.clip()
        const length = Math.min(w - 160, 90 * [...label].length)
        text(label, 34 + length / 2, 0, 90, white, length, serif, 1)
        c.restore()
      }
    } else if (mode === 'chapter') {
      const frameColor = '#f6e4b5'
      c.strokeStyle = ink
      c.lineWidth = 50
      c.strokeRect(0, 0, w, h)
      c.strokeStyle = accent
      c.lineWidth = 2
      c.strokeRect(14, 14, w - 28, h - 28)
      const roman = ['I', 'II', 'III', 'IV'][index] ?? numeral
      box(x - 107, 0, 214, 51, ink)
      text('CHAPTER  ' + roman, x, 28, 19, accent, 200, 'Georgia,serif', 0, 600)
      if (label && age >= 0) {
        c.save()
        c.globalAlpha = enter
        const a = Math.min(w * 0.84, Math.max(460, [...label].length * 64 + 173))
        const top = h - (w < h ? 244 : 164)
        box(x - a / 2, top, a, 112, frameColor)
        c.strokeStyle = ink
        c.lineWidth = 2
        c.strokeRect(x - a / 2 + 7, top + 7, a - 14, 98)
        text(label, x, top + 54, 59, ink, a - 111, serif, 1, 800)
        for (const side of [-1, 1])
          at(x + side * (a / 2 - 33), top + 56, pi / 4, 1, () => box(-6, -6, 12, 12, ink))
        c.restore()
      }
    } else {
      const black = ink,
        red = accent
      poly(red, 0, 0, w * 0.64, 0, 0, h * 0.17)
      poly(black, 0, h * 0.016, w * 0.44, 0, 0, h * 0.081)
      poly(black, 0, h * 0.52, w * 0.12, h * 0.78, w * 0.08, h * 0.61, w * 0.33, h, 0, h)
      poly(red, 0, h * 0.69, w * 0.56, h, 0, h)
      poly(
        red,
        w,
        0,
        w,
        h * 0.67,
        w * 0.88,
        h * 0.48,
        w * 0.94,
        h * 0.54,
        w * 0.81,
        h * 0.08,
        w * 0.93,
        h * 0.24,
      )
      poly(black, w, h * 0.45, w, h, w * 0.45, h, w * 0.97, h * 0.78, w * 0.74, h * 0.84)
      poly(red, w, h * 0.68, w, h, w * 0.39, h)
      c.save()
      c.beginPath()
      c.moveTo(0, h * 0.69)
      c.lineTo(w * 0.56, h)
      c.lineTo(0, h)
      c.clip()
      dots(0, h * 0.69, w * 0.58, h * 0.33, '#080808bb')
      c.restore()
      at(w - 135, 91, -0.22, 1, () => {
        poly(white, -94, -30, 99, -43, 78, 35, -88, 29)
        text('CUT ' + numeral, 1, 0, 39, black, 145, 'Impact, sans-serif')
      })
      if (label && age >= 0) {
        const chars = [...label]
        const length = Math.min(w * 0.83, chars.length * 124)
        const step = length / chars.length
        at(70 + length / 2 - (1 - enter) * w, h - (w < h ? 261 : 167), -0.19, 1, () => {
          poly(
            black,
            -length * 0.57,
            -82,
            length * 0.58,
            -52,
            length * 0.47,
            93,
            -length * 0.59,
            76,
          )
          poly(white, -length * 0.5, 91, length * 0.4, 92, -length * 0.65, 122)
          chars.forEach((letter, j) => {
            const alt = j % 3 === 1
            const tilt = j % 2 === 0 ? 0.082 : -0.09
            at((j - (chars.length - 1) / 2) * step, alt ? -8 : 0, tilt, 1, () => {
              c.transform(1, 0, -0.12, 1, 0, 0)
              if (alt) box(-step * 0.51, -69, step * 1.04, 144, red)
              text(letter, 0, 0, 116, white, step * 0.95, sans, 6)
            })
          })
        })
      }
    }
  }
  const cut = b.cut ?? d.edit.cut
  if (index && f < 6 && k > 0) {
    const a = k * (1 - ease(f / 6))
    if (cut === 'wedge') {
      poly(accent, 0, 0, w * 1.4 * a, 0, w * 0.76 * a, h, 0, h)
      poly(ink, 0, 0, w * 1.1 * a, 0, w * 0.42 * a, h, 0, h)
    }
    if (cut === 'shutter') {
      box(0, 0, w, (h * a) / 2, ink)
      box(0, h - (h * a) / 2, w, (h * a) / 2, ink)
    }
    if (cut === 'snap') {
      c.globalAlpha = 0.29 * a
      box(0, 0, w, h, white)
    }
  }
  c.restore()
}
