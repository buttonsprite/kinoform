import {
  FPS,
  type Film,
  type FilmStyle,
  filmSpec,
  beforeRough,
  blankStyle,
  durationFrames,
} from './film.ts'
export type Sample = { at: number; change: number; detail: number; brightness: number }
type ColorBin = { r: number; g: number; b: number; count: number }
function median(xs: number[]) {
  const sorted = [...xs].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

// Analyse tiny RGB frames. No source pixels, narration or reference filenames go into a style.
export class Observer {
  samples: Sample[] = []
  private previous?: Uint8ClampedArray
  private colors = new Map<number, ColorBin>()
  private edges: number[] = []
  add(at: number, pixels: Uint8ClampedArray, w: number, h: number) {
    let change = 0,
      light = 0,
      detail = 0
    const luma = new Float32Array(w * h)
    for (let i = 0; i < luma.length; i++) {
      const p = i * 4,
        r = pixels[p],
        g = pixels[p + 1],
        b = pixels[p + 2]
      const y = (luma[i] = 0.299 * r + 0.587 * g + 0.114 * b)
      light += y
      if (this.previous)
        change +=
          Math.abs(r - this.previous[p]) +
          Math.abs(g - this.previous[p + 1]) +
          Math.abs(b - this.previous[p + 2])
      if (i % w > 0) detail += Math.abs(y - luma[i - 1])
      const saturation = Math.max(r, g, b) - Math.min(r, g, b)
      if (saturation >= 38 && y > 35 && y < 236) {
        const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5)
        const bin = this.colors.get(key) ?? { r: 0, g: 0, b: 0, count: 0 }
        bin.r += r
        bin.g += g
        bin.b += b
        bin.count++
        this.colors.set(key, bin)
      }
    }
    let best = 0,
      pos = 0
    for (let y = Math.floor(0.55 * h); y < h * 0.94; y++) {
      let hits = 0
      for (let x = Math.floor(w * 0.18); x < 0.82 * w; x++) {
        const j = y * w + x
        if (Math.abs(luma[j] - luma[j - 1]) > 60) hits++
      }
      if (hits > best) {
        best = hits
        pos = y / h
      }
    }
    if (best > w * 0.055) this.edges.push(pos)
    this.previous = pixels
    this.samples.push({
      at,
      change: change / (w * h * 3),
      detail: detail / (w * h),
      brightness: light / (w * h),
    })
  }
  finish(duration: number, ratio: FilmStyle['ratio']) {
    const { samples } = this
    const floor = median(samples.map((s) => s.change))
    const cuts: number[] = []
    for (let i = 1; i < samples.length; i++) {
      const s = samples[i]
      if (
        s.change >= Math.max(26, floor * 3.7) &&
        s.change > samples[i - 1].change &&
        s.change >= (samples[i + 1]?.change ?? 0) &&
        s.at - (cuts.at(-1) ?? 0) > 0.39 &&
        duration - s.at > 0.3
      )
        cuts.push(s.at)
    }
    const rhythm = cuts.length
      ? [...cuts, duration].map((x, i) => +(x - (cuts[i - 1] ?? 0)).toFixed(3)).slice(0, 120)
      : []
    const bin = [...this.colors.values()].sort((a, b) => b.count - a.count)[0]
    const accent = bin
      ? '#' +
        [bin.r, bin.g, bin.b]
          .map((x) =>
            Math.round(x / bin.count)
              .toString(16)
              .padStart(2, '0'),
          )
          .join('')
      : null
    const pos = median(this.edges)
    const band =
      this.edges.length > samples.length * 0.38 &&
      median(this.edges.map((x) => Math.abs(pos - x))) < 0.045
        ? +clamp(pos, 0.56, 0.9).toFixed(2)
        : null
    const mid = median(samples.map((s) => s.brightness))
    const shot = median(rhythm)
    const style: FilmStyle = {
      ...blankStyle(),
      name: '参考风格',
      ratio,
      rhythm,
      ...(accent ? { accent } : {}),
      ...(band ? { baseline: band } : {}),
      subtitle: mid < 95 ? 'outline' : 'box',
      title: shot && shot < 2 ? 'title.hit' : 'title.marker',
    }
    return {
      style,
      cuts,
      sampleCount: samples.length,
      accent,
      band,
      brightness: Math.round(mid),
      medianShot: shot || null,
    }
  }
}

// Non-destructive, time-ordered selects. Never reorder speech or silently replace locked passages.
export function roughCut(m: Film, analysis: Map<string, Sample[]>, seconds: number): Film {
  if (!Number.isFinite(seconds) || seconds <= 0) throw Error('目标时长需要大于零')
  beforeRough(m)
  let left = Math.min(durationFrames(m), Math.round(seconds * FPS))
  if (left < m.clips.length) throw Error('目标时长太短')
  let remaining = durationFrames(m)
  const weights = m.style.rhythm.length ? m.style.rhythm : [3.5]
  const clips = []
  for (let i = 0; i < m.clips.length; i++) {
    const c = m.clips[i],
      len = c.out - c.in
    const budget = Math.max(
      left - (remaining - len),
      Math.min(
        left - (m.clips.length - i - 1),
        Math.max(1, Math.round((len / remaining) * left)),
        len,
      ),
    )
    remaining -= len
    if (budget < 1) continue
    if (budget === len || m.sources.find((s) => s.file === c.source)?.kind === 'image') {
      clips.push({ ...c, out: c.in + budget })
      left -= budget
      continue
    }
    const samples = analysis.get(c.source) ?? []
    let used = 0,
      last = c.in
    while (used < budget) {
      if (clips.length >= 5000) throw Error('镜头过多，请按章节分开剪辑')
      let want = Math.min(
        budget - used,
        Math.max(12, Math.round(weights[clips.length % weights.length] * FPS)),
      )
      if (budget - used - want < 12) want = budget - used
      const end = c.in + Math.round((len * (used + want)) / budget)
      const range = samples.filter((x) => x.at * FPS >= last && x.at * FPS < end)
      let best = last,
        bestScore = -Infinity
      for (const point of range) {
        const score =
          point.detail * 2 +
          Math.min(point.change, 18) -
          (point.brightness < 18 || point.brightness > 245 ? 75 : 0)
        if (score > bestScore) {
          bestScore = score
          best = clamp(Math.round(point.at * FPS - want / 2), last, end - want)
        }
      }
      clips.push({
        ...c,
        id: used ? crypto.randomUUID() : c.id,
        in: best,
        out: best + want,
        highlight: used ? '' : c.highlight,
      })
      used += want
      last = end
      left -= want
    }
  }
  return filmSpec.parse({ ...m, clips })
}

// Keep a small amount of air around a spoken phrase. The input is an RMS level per video frame.
export function spokenRanges(volume: Float32Array, minimum = 0.7, padding = 0.16) {
  const threshold = Math.pow(10, -38 / 20)
  const minFrames = Math.round(minimum * FPS),
    pad = Math.round(padding * FPS)
  const intervals: { start: number; end: number }[] = []
  let left = 0
  for (let i = 0; i < volume.length; ) {
    if (volume[i] >= threshold) {
      i++
      continue
    }
    const start = i
    while (i < volume.length && volume[i] < threshold) i++
    if (i - start < minFrames) continue
    const right = start === 0 ? 0 : start + pad
    if (right > left) intervals.push({ start: left, end: right })
    left = i === volume.length ? i : i - pad
  }
  if (left < volume.length) intervals.push({ start: left, end: volume.length })
  return intervals
}
