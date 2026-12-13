import { variety } from './variety.ts'
import type { Bundle, Copy } from '../src/model.ts'

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (t: number) => 1 - (1 - clamp(t)) ** 3
const pi = Math.PI
const sans = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
const serif = '"Songti SC","STSong","Noto Serif CJK SC",serif'
type Pen = CanvasRenderingContext2D
function print(
  c: Pen,
  x: number,
  y: number,
  text: string,
  color: string,
  size: number,
  w: number,
  face = sans,
  bold = 900,
  thicken = 0,
) {
  c.font = bold + ' ' + size + 'px ' + face
  c.font =
    bold + ' ' + Math.min(size, (size * w) / Math.max(1, c.measureText(text).width)) + 'px ' + face
  c.fillStyle = c.strokeStyle = color
  c.lineWidth = thicken
  c.textBaseline = 'middle'
  if (thicken) c.strokeText(text, x, y)
  c.fillText(text, x, y)
}
function rect(c: Pen, x: number, y: number, w: number, h: number, r: number, bg: string) {
  c.fillStyle = bg
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function line(c: Pen, d: string, ink: string, width = 5) {
  c.strokeStyle = ink
  c.lineWidth = width
  c.stroke(new Path2D(d))
}
function disk(c: Pen, x: number, y: number, r: number, ink: string) {
  c.fillStyle = ink
  c.beginPath()
  c.arc(x, y, r, 0, pi * 2)
  c.fill()
}
function fill(c: Pen, d: string, color: string) {
  c.fillStyle = color
  c.fill(new Path2D(d))
}
function press(c: Pen, b: Bundle, copy: Copy, f: number) {
  const { paper, ink, accent, spot } = b.style.colors
  const { reveal, strike, hold } = b.recipe.cue
  const t = f / b.recipe.frames,
    cut = ease((f - strike) / (reveal - strike))
  const arrive = ease((f - reveal) / (hold - reveal)),
    after = f >= reveal
  rect(c, 0, 0, 1280, 720, 0, paper)
  // Two-colour risograph, dot screens and an irregular deckled edge.
  c.save()
  c.translate(1053, 380)
  c.rotate(-0.14)
  disk(c, 0, 0, 498, accent)
  c.beginPath()
  c.arc(0, 0, 498, 0, pi * 2)
  c.clip()
  c.globalAlpha = 0.56
  for (let y = -475; y < 520; y += 15)
    for (let x = -480; x < 498; x += 15) {
      const r = clamp(1 - (x + 460) / 680) * 4.7
      if (r > 0.3) disk(c, x, y, r, ink)
    }
  c.restore()
  const editor = document.getElementById('press-photo') as HTMLImageElement
  if (editor?.naturalWidth) c.drawImage(editor, 573, 48, 786, 786)
  c.save()
  c.translate(44, 48)
  c.rotate(-0.024)
  rect(c, 0, 0, 407, 53, 0, ink)
  print(c, 19, 28, copy.topic, paper, 30, 364, serif, 800)
  line(c, 'M0 67H519', ink, 3)
  line(c, 'M0 74H519', ink, 1)
  c.restore()
  const headline = after ? copy.answer : copy.guess
  const chars = [...headline]
  const split = chars.length <= 3 ? chars.length : Math.ceil((chars.length - 1) / 2)
  const first = chars.slice(0, split).join(''),
    second = chars.slice(split).join('')
  c.save()
  c.translate(36, 158)
  c.rotate(-0.052)
  if (after) {
    c.beginPath()
    c.rect(-44, -70, 690 * arrive, 580)
    c.clip()
  }
  print(c, 8, second ? 116 : 253, first, ink, second ? 194 : 181, 580, serif, 900, 3.7)
  if (second) {
    c.translate(8, 249)
    c.rotate(-0.026)
    rect(c, -2, 13, 572, 214, 0, ink)
    rect(c, -7, 0, 570, 211, 0, spot)
    print(c, 14, 109, second, paper, 168, 534, sans, 950, 2)
  }
  c.restore()
  if (!after && cut > 0) {
    c.save()
    c.beginPath()
    c.rect(10, 150, 668 * cut, 500)
    c.clip()
    line(c, 'M35 511L592 214L87 432', accent, 18)
    c.restore()
  }
  // Mechanical registration marks and a moving strip of photographic negatives.
  c.save()
  c.translate(-55, 668)
  c.rotate(-0.09)
  rect(c, 0, 0, 757, 190, 0, ink)
  for (let i = 0; i < 26; i++) rect(c, i * 29 + ((t * 116) % 29), 9, 17, 12, 2, paper)
  for (let i = 0; i < 5; i++) {
    const x = 38 + i * 166 - t * 55
    c.save()
    rect(c, x, 34, 153, 115, 0, lilacPaper(i))
    c.clip()
    if (editor?.naturalWidth) c.drawImage(editor, 28 + 125 * i, 195, 573, 415, x, 34, 153, 115)
    c.restore()
  }
  c.restore()
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(691, 158)
    c.rotate(-0.12 + i * 0.43)
    fill(c, 'M0 4L-76 -25L-62 -45Z', i === 1 ? spot : ink)
    c.restore()
  }
}
function lilacPaper(i: number) {
  return ['#f5dec3', '#fd7646', '#ffdb31'][i % 3]
}
function office(c: Pen, b: Bundle, copy: Copy, f: number) {
  const { paper, ink, spot, accent } = b.style.colors
  const { strike, reveal, hold } = b.recipe.cue
  const p = f / b.recipe.frames,
    swap = ease((f - reveal) / (hold - reveal)),
    move = ease((f - strike) / (reveal - strike))
  const mint = '#a2e2cd',
    purple = '#bdaffc',
    apricot = '#ffbf95'
  rect(c, 0, 0, 1280, 720, 0, paper)
  c.save()
  c.translate(640, 0)
  c.textAlign = 'center'
  rect(c, -164, 47, 328, 54, 27, ink)
  print(c, 0, 74, copy.topic, paper, 27, 267)
  const q = f >= reveal
  c.save()
  c.translate(0, 204 - 7 * move)
  c.rotate(q ? -0.04 * (1 - swap) : 0)
  if (q) {
    c.scale(0.77 + 0.23 * swap, 0.77 + 0.23 * swap)
    rect(c, -313, -32, 626 * swap, 99, 4, spot)
  }
  print(c, 0, 0, q ? copy.answer : copy.guess, ink, 114, 1084, sans, 950, 3)
  c.restore()
  if (!q && move > 0) {
    c.save()
    c.beginPath()
    c.rect(-441, 110, 882 * move, 180)
    c.clip()
    line(c, 'M-437 212Q-95 164 400 208L-323 241', accent, 12)
    c.restore()
  }
  c.restore()
  c.save()
  c.translate(640, 460 + 9 * (1 - ease(p * 5)))
  const area = 1020
  rect(c, -area / 2, -125, area, 290, 32, ink)
  for (let i = 0; i < 43; i++) rect(c, -465 + 22 * i, -97, 2, i % 5 === 0 ? 19 : 8, 1, '#999eab')
  const cards = [purple, mint, apricot, purple, mint]
  for (let i = 0; i < 5; i++) {
    c.save()
    c.translate(-469 + 190 * i, -59)
    if (i === 0) {
      c.translate(-45 * move + 45 * swap, -48 * move + 48 * swap)
      c.rotate(-0.11 * move + 0.11 * swap)
      rect(c, -7, -7, 191, 136, 16, spot)
    }
    const sw = i === 0 && q
    rect(c, 0, 0, 177, 122, 11, sw ? spot : cards[i])
    c.clip()
    if (sw) {
      c.save()
      c.translate(88, 63)
      c.rotate(0.09)
      fill(c, 'M0 -55Q4 -6 51 0Q5 6 0 54Q-5 6 -54 0Q-5 -6 0 -55Z', ink)
      c.restore()
    } else if (i === 1) {
      rect(c, 30, 21, 117, 79, 6, ink)
      rect(c, 35, 37, 107, 59, 4, paper)
      for (let j = 0; j < 3; j++) disk(c, 41 + 10 * j, 29, 3, spot)
      rect(c, 45, 49, 37, 37, 4, purple)
      rect(c, 91, 53, 42, 5, 2, ink)
      rect(c, 91, 65, 30, 4, 2, ink)
    } else if (i === 2) {
      disk(c, 88, 62, 40, ink)
      fill(c, 'M79 46L105 62L79 79Z', paper)
    } else {
      const shape = 'M-30 120L40 43L89 91L114 69L193 126V148H-30Z'
      disk(c, 124, 32, 19, spot)
      line(c, shape, ink, 10)
      fill(c, shape, paper)
    }
    c.restore()
  }
  rect(c, -469, 83, 938, 51, 10, '#393d44')
  for (let i = 0; i < 141; i++) {
    const y =
      2 + 14 * Math.abs(Math.sin(i * 0.68) * Math.cos(i * 0.12)) + 4 * Math.sin(i * 2.66) ** 2
    rect(c, -458 + i * 6.51, 108 - y, 3.2, 2 * y, 1, mint)
  }
  const needle = -452 + 905 * p
  rect(c, needle - 3, -110, 6, 257, 3, accent)
  fill(c, 'M' + (needle - 17) + ' -115h34l-17 20Z', accent)
  c.restore()
  const x = 356 - 45 * move + 45 * swap,
    y = 503 - 49 * move + 49 * swap
  c.save()
  c.translate(x, y)
  c.rotate(-0.09)
  const arrow = 'M0 0L9 107L40 83L69 126L92 111L65 68L104 58Z'
  fill(c, arrow, '#fff')
  line(c, arrow, ink, 8)
  if (q && swap < 1)
    for (let i = 0; i < 5; i++) {
      c.rotate(-0.84)
      line(c, 'M0 -41v-32', accent, 8)
    }
  c.restore()
}
export function draw(canvas: HTMLCanvasElement, b: Bundle, value: Copy, frame: number) {
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  if (b.style.layout === 'variety') return variety(c, b, b.style, value, frame)
  c.save()
  c.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0)
  c.lineJoin = c.lineCap = 'round'
  if (b.style.layout === 'news') press(c, b, value, frame)
  else office(c, b, value, frame)
  c.restore()
}
