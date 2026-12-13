import { type FilmStyle, FPS } from './film.ts'
import { eventSpec, tracksSpec, type TrackEvent, type Lane } from './tracks.ts'

// Track compact, high-contrast runs across adjacent frames. Geometry is measured;
// captions, reaction graphics and motion are hypotheses for local review.
type Box = { x: number; y: number; w: number; h: number; lane: Lane; stamp: number[] }
type Span = { first: number; last: number; initial: Box; box: Box; count: number }
function regions(img: Uint8ClampedArray, w: number, h: number) {
  const lines: { y: number; l: number; r: number }[] = []
  const luminosity = new Float32Array(w * h)
  for (let i = 0; i < luminosity.length; i++)
    luminosity[i] = (img[i * 4] * 3 + img[i * 4 + 1] * 6 + img[i * 4 + 2]) / 10
  for (let y = 1; y < h - 1; y++) {
    const edges: number[] = []
    for (let x = 1; x < w - 1; x++) {
      const s = y * w + x
      if (Math.abs(luminosity[s] - luminosity[s - 1]) > 52) edges.push(x)
    }
    if (edges.length >= 5) lines.push({ y, l: edges[0], r: edges[edges.length - 1] })
  }
  const boxes: Box[] = []
  for (let j = 0; j < lines.length; ) {
    const first = lines[j++]
    let l = first.l,
      r = first.r,
      bottom = first.y,
      rows = 1
    while (j < lines.length && lines[j].y - bottom <= 2) {
      const row = lines[j++]
      bottom = row.y
      l = Math.min(l, row.l)
      r = Math.max(r, row.r)
      rows++
    }
    const width = (r - l + 1) / w,
      height = (bottom - first.y + 1) / h
    const x = (l + r + 1) / (2 * w),
      y = (first.y + bottom + 1) / (2 * h)
    if (
      rows < 2 ||
      width < 0.06 ||
      width > 0.94 ||
      height > 0.56 ||
      height < 0.013 ||
      rows / (height * h) < 0.45
    )
      continue
    const lane: Lane =
      height < 0.115 && y > 0.64 && Math.abs(x - 0.5) < 0.18 && width > 0.15
        ? 'caption'
        : height < 0.25 && width > height * 1.48
          ? 'title'
          : Math.abs(0.5 - x) > 0.16 && width < 0.42 && height > 0.07
            ? 'sticker'
            : 'fx'
    const stamp = []
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) {
        stamp.push(
          luminosity[
            (first.y + Math.floor(((bottom - first.y) * j) / 3)) * w +
              l +
              Math.floor(((r - l) * i) / 7)
          ],
        )
      }
    boxes.push({ lane, x, y, w: width, h: height, stamp })
  }
  return boxes
}
const round = (v: number) => Math.round(v * 1000) / 1000
const labels = {
  picture: '镜头',
  caption: '疑似字幕',
  title: '疑似花字',
  sticker: '疑似贴纸或反应窗',
  fx: '局部图形变化',
  cut: '疑似转场',
  audio: '视频音轨',
}

export class RegionTracker {
  private ongoing: Span[] = []
  private finished: Span[] = []
  private frames: number[] = []
  add(frame: number, data: Uint8ClampedArray, w: number, h: number) {
    const next: Span[] = []
    for (const box of regions(data, w, h)) {
      let index = -1,
        best = 0.25
      for (const [i, s] of this.ongoing.entries()) {
        const prev = s.box
        if (prev.lane !== box.lane) continue
        const delta =
          box.stamp.reduce((sum, v, k) => sum + Math.abs(v - prev.stamp[k]), 0) / box.stamp.length
        const geometry =
          Math.abs(box.y - prev.y) * 2 +
          Math.abs(box.x - prev.x) +
          Math.abs(box.w - prev.w) * 0.4 +
          Math.abs(box.h - prev.h) * 0.6
        if (geometry < best && delta < 62) {
          best = geometry
          index = i
        }
      }
      if (index < 0) next.push({ initial: box, box, first: frame, last: frame, count: 1 })
      else {
        const [prev] = this.ongoing.splice(index, 1)
        next.push({ ...prev, last: frame, count: prev.count + 1, box })
      }
    }
    this.finished.push(...this.ongoing)
    this.ongoing = next
    this.frames.push(frame)
  }
  result(style: FilmStyle, frames: number, cuts: number[], audio: boolean, changes: number[]) {
    const step = Math.max(1, Math.round(frames / this.frames.length))
    const events: TrackEvent[] = []
    const starts = [0, ...cuts.map((s) => Math.round(s * FPS)).filter((f) => f > 0 && f < frames)]
    for (const [i, from] of starts.entries())
      events.push(
        eventSpec.parse({
          lane: 'picture',
          from,
          to: starts[i + 1] ?? frames,
          label: '镜头 ' + (i + 1),
          origin: 'estimate',
          evidence: '按相邻采样画面的差异划分，边界待核对',
        }),
      )
    if (audio)
      events.push(
        eventSpec.parse({
          lane: 'audio',
          from: 0,
          to: frames,
          label: '混合音轨',
          origin: 'estimate',
          evidence: '文件含音轨，未分离人声和其他声音',
        }),
      )
    for (const span of [...this.finished, ...this.ongoing]) {
      const { first, last, initial, box, count } = span
      if (count < 2 || (count === this.frames.length && count > 5 && box.lane !== 'caption'))
        continue
      const dx = box.x - initial.x,
        dy = box.y - initial.y
      const moved = Math.hypot(dx, dy) > 0.04
      if (box.lane === 'fx' && !moved && Math.abs(box.w - initial.w) < 0.03) continue
      const motion = moved
        ? Math.abs(dx) > Math.abs(dy)
          ? dx > 0
            ? '向右移动'
            : '向左移动'
          : dy > 0
            ? '向下移动'
            : '向上移动'
        : Math.abs(box.w - initial.w) > 0.048
          ? box.w > initial.w
            ? '区域变宽'
            : '区域收窄'
          : '位置基本稳定'
      events.push(
        eventSpec.parse({
          lane: box.lane,
          from: first,
          to: Math.min(frames, last + step),
          label: labels[box.lane],
          origin: 'estimate',
          x: round(box.x),
          y: round(box.y),
          area: [round(box.w), round(box.h)],
          motion,
          evidence: '连续 ' + count + ' 次采样出现高反差区域。需要核实是否属于后期叠加。',
        }),
      )
    }
    // A hard cut alone is not evidence of a transition.
    for (let i = 1; i < changes.length; ) {
      if (changes[i] < 18) {
        i++
        continue
      }
      const j = i
      while (i < changes.length && changes[i] >= 18) i++
      if (i - j >= 2 && i - j <= 6 && step <= 8 && Math.max(...changes.slice(j, i)) > 34)
        events.push(
          eventSpec.parse({
            lane: 'cut',
            from: this.frames[j - 1],
            to: this.frames[i] ?? frames,
            label: labels.cut,
            origin: 'estimate',
            motion: '连续全幅变化',
            evidence: '需排除运镜或主体快速移动',
          }),
        )
    }
    return tracksSpec.parse({
      format: 'edit-tracks/1',
      frames,
      fps: FPS,
      step,
      style,
      events: events.sort((a, b) => a.from - b.from),
    })
  }
}
