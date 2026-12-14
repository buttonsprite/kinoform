import { joinPlan, originalIndex } from '../src/joins.ts'
import { transition } from './joins.ts'
import { still } from './media.ts'
import { directFrame } from './art.ts'
import { graphics } from './graphics.ts'
import { evaluate } from '../src/scene.ts'
import { drawSubject } from './scene.ts'
import type { Media } from './media.ts'
import type { Bundle } from '../src/model.ts'
import { dimensions, FPS, type Film, type Clip, type Cue, type FilmStyle } from '../src/film.ts'
import { variety } from './variety.ts'
import { direct } from '../src/model.ts'
export type Paint = ReturnType<typeof compositor>

function colors(hex: string) {
  const [r, g, b] = [1, 3, 5].map((pos) => parseInt(hex.slice(pos, pos + 2), 16))
  return r * 0.299 + g * 0.587 + b * 0.114 > 157 ? '#111312' : '#ffffff'
}
const font = {
  sans: '"PingFang SC","Microsoft YaHei",sans-serif',
  serif: '"Songti SC","Noto Serif CJK SC",serif',
  mono: 'Menlo,monospace',
}
function caption(
  ctx: CanvasRenderingContext2D,
  text: string,
  style: FilmStyle,
  w: number,
  h: number,
  kind: 'card' | 'sub' | 'title',
) {
  const unit = Math.min(w, h)
  let size = unit * (kind === 'sub' ? style.size : kind === 'card' ? 0.078 : 0.069)
  const maxWidth = w * 0.84
  const width = (txt: string) => ctx.measureText(txt).width
  const apply = () => {
    ctx.font = '800 ' + size + 'px ' + font[style.font]
  }
  function split() {
    const out: string[] = []
    let line = ''
    for (const ch of text) {
      if (line && width(line + ch) > maxWidth) {
        out.push(line)
        line = ''
      }
      line += ch
    }
    if (line) out.push(line)
    return out
  }
  apply()
  let lines = split()
  for (let step = 0; step < 18 && lines.length > (kind === 'sub' ? 3 : 4); step++) {
    size *= 0.9
    apply()
    lines = split()
  }
  const spacing = size * 1.4
  const total = spacing * lines.length
  const y = Math.max(
    total / 2 + size,
    Math.min(
      h - total / 2 - size,
      h * (kind === 'sub' ? style.baseline : kind === 'title' ? 0.2 : 0.5),
    ),
  )
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  lines.forEach((s, i) => {
    const cy = y + spacing * (i - (lines.length - 1) / 2),
      x = w / 2,
      span = width(s) + size * 0.82
    if (kind === 'sub' && style.subtitle === 'outline') {
      ctx.lineWidth = size * 0.14
      ctx.strokeStyle = style.ink
      ctx.strokeText(s, x, cy)
      ctx.fillStyle = colors(style.ink)
    } else {
      const color = kind === 'sub' && style.subtitle === 'box' ? style.ink : style.accent
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.roundRect(x - span / 2, cy - spacing * 0.49, span, spacing * 0.98, size * 0.16)
      ctx.fill()
      ctx.fillStyle = colors(color)
    }
    ctx.fillText(s, x, cy)
  })
}
function activeCue(list: Cue[], f: number) {
  let a = 0,
    b = list.length
  while (a < b) {
    const n = (a + b) >> 1
    if (list[n].from <= f) a = n + 1
    else b = n
  }
  const v = list[a - 1]
  return v && v.to > f ? v.text : undefined
}

// Only the point-in-time frame and the pinned style determine each export frame.
export function compositor(canvas: HTMLCanvasElement, kit: Bundle, media?: Media) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const swap = document.createElement('canvas')
  const layer = document.createElement('canvas')
  layer.width = 1280
  layer.height = 720
  const brush = layer.getContext('2d', { willReadFrequently: true })!
  const registry = kit.style
  if (registry.layout !== 'variety') throw Error('需要可复用元素库')
  const items = registry.assets
  const screens = new Map<string, Bundle>()
  function effect(
    canvasWidth: number,
    canvasHeight: number,
    design: FilmStyle,
    id: string,
    t: number,
    x: number,
    y: number,
    scale: number,
    text?: string,
    alt?: string,
  ) {
    if (t < 0 || t >= 1) return
    const asset = items.find((a) => a.id === id)
    if (!asset) throw Error('当前风格库没有 ' + id)
    const key = JSON.stringify([design.accent, design.ink, id, text, alt])
    let view = screens.get(key)
    if (!view) {
      const paint = {
        ...registry,
        colors: { ...registry.colors, spot: design.accent, ink: design.ink },
      }
      view = direct({ ...kit, style: paint }, { solo: id, text, alt })
      if (screens.size > 128) screens.clear()
      screens.set(key, view)
    }
    const style = view.style
    if (style.layout !== 'variety') return
    variety(brush, view, style, view.project.defaults, Math.floor(t * view.recipe.frames), true)
    if (asset.type === '转场') {
      ctx.drawImage(layer, 0, 0, canvasWidth, canvasHeight)
    } else {
      const s = scale * Math.min(canvasHeight / 720, canvasWidth / 1000)
      ctx.drawImage(
        layer,
        canvasWidth * x - (layer.width * s) / 2,
        canvasHeight * y - (layer.height * s) / 2,
        layer.width * s,
        layer.height * s,
      )
    }
  }
  return (
    m: Film,
    i: number,
    frame: number,
    offset: number,
    total: number,
    img: CanvasImageSource,
    iw: number,
    ih: number,
    outgoing?: HTMLCanvasElement,
  ) => {
    const clip = m.clips[i],
      design = m.style
    const [w, h] = dimensions(design)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const len = clip.out - clip.in
    const n = frame - offset
    ctx.fillStyle = design.ink
    ctx.fillRect(0, 0, w, h)
    const s = design.fit === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih)
    if (design.direction && clip.beat)
      directFrame(ctx, design, clip.beat, n, len, originalIndex(m, i), img, iw, ih)
    else ctx.drawImage(img, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s)
    const scene = clip.scene
    const motion = scene ? evaluate(scene, clip.in + n) : undefined
    const dx = (w - iw * s) / 2,
      dy = (h - ih * s) / 2
    if (scene && motion && !scene.plate) {
      const image = media?.get(scene.image)?.image
      if (!image) throw Error('找不到镜头主体 ' + scene.image)
      ctx.save()
      ctx.translate(dx, dy)
      ctx.beginPath()
      ctx.rect(0, 0, iw * s, ih * s)
      ctx.clip()
      drawSubject(ctx, scene, image, motion.subject, motion.alpha, iw * s, ih * s)
      ctx.restore()
    }
    if (clip.graphics) graphics(ctx, clip.graphics, n, media, img, iw, ih)
    const opening = m.opening && frame < Math.min(2 * FPS, Math.max(1, Math.floor(total * 0.3)))
    const closing =
      m.closing && total - frame <= Math.min(2 * FPS, Math.max(1, Math.floor(total * 0.3)))
    if (opening || closing) {
      ctx.fillStyle = '#12131668'
      ctx.fillRect(0, 0, w, h)
      caption(ctx, opening ? m.opening : m.closing, design, w, h, 'card')
    } else if (clip.highlight) {
      const t = n / Math.min(len, Math.round(2.5 * FPS))
      const a = items.find((x) => x.id === design.title)
      if (t < 1) {
        if (a && [...clip.highlight].length <= a.max) {
          effect(
            w,
            h,
            design,
            a.id,
            t,
            0.5,
            0.22,
            0.73,
            clip.highlight,
            a.alt ? clip.highlight : undefined,
          )
        } else caption(ctx, clip.highlight, design, w, h, 'title')
        if (design.sticker) effect(w, h, design, design.sticker, t, 0.79, 0.57, 0.49)
        if (design.emphasis) effect(w, h, design, design.emphasis, t, 0.5, 0.22, 0.78)
      }
    }
    for (const fx of clip.layers) {
      if (n < fx.from || n >= fx.to) continue
      const anchor = fx.follow && motion?.[fx.follow]
      if (anchor) {
        ctx.save()
        ctx.translate(dx + anchor.x * iw * s, dy + anchor.y * ih * s)
        ctx.rotate(anchor.angle)
        // Bound effects use the object's current width rather than the canvas width.
        const scale = (anchor.width * iw * s) / (320 * Math.min(h / 720, w / 1000))
        ctx.scale(scale, scale)
        ctx.translate(-w / 2, -h / 2)
      }
      effect(
        w,
        h,
        design,
        fx.asset,
        (n - fx.from) / (fx.to - fx.from),
        anchor ? 0.5 : fx.x,
        anchor ? 0.5 : fx.y,
        fx.scale,
        fx.text,
        fx.alt,
      )
      if (anchor) ctx.restore()
    }
    const join = joinPlan(m, i)
    if (join && outgoing && n < join.frames + join.start) transition(ctx, outgoing, swap, join, n)
    const sub = activeCue(m.subtitles, frame) ?? clip.caption
    if (sub) caption(ctx, sub, design, w, h, 'sub')
    // Wipes straddle a hard cut; sound and the two source durations never overlap.
    function edge(next: Clip, prev: Clip, at: number) {
      const id = next.transition === undefined ? design.transition : next.transition
      const a = items.find((x) => x.id === id)
      if (!a) return
      const half = Math.min(
        Math.round((a.duration * FPS) / 2),
        Math.floor((prev.out - prev.in) / 2),
        Math.floor((next.out - next.in) / 2),
      )
      if (half > 0 && Math.abs(frame - at) < half)
        effect(w, h, design, a.id, 0.5 + (frame - at) / (2 * half), 0.5, 0.5, 1)
    }
    if (i) edge(clip, m.clips[i - 1], offset)
    if (i < m.clips.length - 1) edge(m.clips[i + 1], clip, offset + len)
  }
}

export function stylePreview(canvas: HTMLCanvasElement, style: FilmStyle) {
  const c = canvas.getContext('2d')!,
    w = canvas.width,
    h = canvas.height
  const p = c.createLinearGradient(0, 0, w, h)
  p.addColorStop(0, style.ink)
  p.addColorStop(1, '#464850')
  c.fillStyle = p
  c.fillRect(0, 0, w, h)
  c.fillStyle = style.accent
  c.globalAlpha = 0.17
  c.beginPath()
  c.arc(w * 0.84, h * 0.35, h * 0.52, 0, Math.PI * 2)
  c.fill()
  c.globalAlpha = 1
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.font = '900 40px ' + font[style.font]
  c.fillStyle = style.accent
  c.fillText('今天，开拍。', 28, 62, w - 56)
  caption(c, '准备好了吗？', { ...style, size: style.size * 2.4 }, w, h, 'sub')
}

export function heldFrames(kit: Bundle, media: Media) {
  let owner: Film | undefined
  const cache = new Map<number, Promise<HTMLCanvasElement>>()
  return function held(m: Film, i: number, offset: number, total: number, n = 0) {
    const p = joinPlan(m, i)
    if (!p || n >= p.frames + p.start) return
    if (owner !== m) {
      cache.clear()
      owner = m
    }
    const existing = cache.get(i)
    if (existing) return existing
    const job = (async () => {
      let j = i - 1,
        start = offset
      // A split inside a transition retains its original predecessor.
      let seek = m.clips[i].beat!.offset
      while (seek > 0 && j > 0) {
        const a = m.clips[j],
          b = m.clips[j + 1]
        if (
          a.source !== b.source ||
          a.out !== b.in ||
          !a.beat ||
          a.beat.offset + a.out - a.in !== seek
        )
          break
        seek = a.beat.offset
        start -= a.out - a.in
        j--
      }
      const c = m.clips[j],
        source = media.get(c.source)!
      const image = await still(source, c.out - 1)
      const cv = document.createElement('canvas')
      compositor(cv, kit, media)(
        m,
        j,
        start - 1,
        start - (c.out - c.in),
        total,
        image,
        source.info.width,
        source.info.height,
      )
      return cv
    })()
    if (cache.size >= 2) cache.delete(cache.keys().next().value!)
    cache.set(i, job)
    return job
  }
}
