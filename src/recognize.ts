import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { tracksSpec, type Tracks } from './tracks.ts'
import { type Key } from './scene.ts'
export function apple(op: 'read-text' | 'transcribe', args: string[]) {
  if (process.platform !== 'darwin')
    throw Error('此命令使用 Mac 本机识别。其他设备请导入 SRT 或已标记的轨道')
  const dir = mkdtempSync(join(tmpdir(), 'kino-read-'))
  try {
    const binary = join(dir, op)
    execFileSync(
      'xcrun',
      ['--sdk', 'macosx', 'swiftc', resolve('native', op + '.swift'), '-o', binary],
      { timeout: 90000 },
    )
    return JSON.parse(
      execFileSync(binary, args, { encoding: 'utf8', timeout: 1200000, maxBuffer: 32000000 }),
    )
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
}
type Box = { x: number; y: number; w: number; h: number; text: string; score: number }
type Scan = { frame: number; boxes: Box[]; faces?: Box[] }
const unit = (x: number) => Math.max(0, Math.min(1, +x.toFixed(5)))
export function textTracks(t: Tracks, rows: Scan[], step: number) {
  const spans: { text: string; keys: Key[]; h: number; score: number }[] = []
  const active = new Map<string, typeof spans>()
  // Fixed corner graphics can produce dozens of inconsistent OCR readings over the same pixels.
  // Keep the geometric evidence as one proposal. Never combine central subtitles or numerical timers.
  const corners: { x: number; y: number; items: { frame: number; b: Box }[] }[] = []
  for (const row of rows)
    for (const b of row.boxes) {
      if (
        (b.y > 0.15 && b.y < 0.84) ||
        Math.abs(b.x - 0.5) < 0.31 ||
        b.w > 0.26 ||
        b.h > 0.095 ||
        /\d[:.]?\d/.test(b.text)
      )
        continue
      let c = corners.find(
        (t) =>
          Math.abs(t.x - b.x) < 0.043 &&
          Math.abs(t.y - b.y) < 0.029 &&
          t.items.at(-1)?.frame !== row.frame,
      )
      if (!c) {
        c = { x: b.x, y: b.y, items: [] }
        corners.push(c)
      }
      c.items.push({ frame: row.frame, b })
    }
  const merged = new Set<Box>()
  for (const c of corners) {
    const items = c.items,
      span = items.at(-1)!.frame - items[0].frame
    if (
      items.length < 6 ||
      items.length < rows.length * 0.4 ||
      span > items.length * step * 1.35 ||
      new Set(items.map((p) => p.b.text)).size < 3
    )
      continue
    for (const p of items) merged.add(p.b)
    t.events.push({
      lane: 'picture',
      from: items[0].frame,
      to: Math.min(t.frames, items.at(-1)!.frame + step),
      origin: 'estimate',
      motion: '固定角标',
      label: '固定角标候选',
      x: unit(c.x),
      y: unit(c.y),
      area: [unit(items[0].b.w), unit(items[0].b.h)],
      evidence: '同一角落出现 ' + items.length + ' 次，文字读数不稳定。请核对是否为角标。',
      rule: '',
      use: false,
    })
  }
  for (const row of rows) {
    const next = new Map<string, typeof spans>()
    for (const b of row.boxes) {
      if (merged.has(b)) continue
      const text = b.text.trim().slice(0, 240),
        name = text.replaceAll(/\s/g, '')
      if (!name || b.w <= 0 || b.h <= 0) continue
      const matches = active.get(name) ?? []
      let nearest = -1,
        distance = 0.14
      for (const [i, s] of matches.entries()) {
        const p = s.keys.at(-1)!
        const d = Math.hypot(p.x - b.x, p.y - b.y)
        if (d < distance && row.frame - p.at <= step * 1.5) {
          nearest = i
          distance = d
        }
      }
      let span = matches.splice(nearest, nearest < 0 ? 0 : 1)[0]
      if (!span) {
        span = { text, keys: [], h: unit(b.h), score: b.score }
        spans.push(span)
      }
      span.keys.push({
        at: row.frame,
        x: unit(b.x),
        y: unit(b.y),
        width: Math.max(0.0001, unit(b.w)),
        angle: 0,
      })
      span.score = Math.min(span.score, b.score)
      next.set(name, [...(next.get(name) ?? []), span])
    }
    active.clear()
    for (const [k, v] of next) active.set(k, v)
  }
  for (const span of spans) {
    const { keys, text, h } = span,
      a = keys[0],
      last = keys.at(-1)!
    const dialogue = a.y > 0.64 && Math.abs(a.x - 0.5) < 0.19 && h < 0.12
    t.events.push({
      lane: dialogue ? 'caption' : a.y < 0.16 || /\d[:.]/.test(text) ? 'picture' : 'title',
      label: text,
      origin: 'estimate',
      x: a.x,
      y: a.y,
      area: [a.width, h],
      path: keys,
      from: a.at,
      to: keys.length > 1 ? Math.min(last.at + step, t.frames) : null,
      motion: '文字位置',
      evidence: '本机文字识别 · ' + keys.length + ' 个采样点。可能是原画文字，请核对内容及类别。',
      use: false,
      rule: '',
    })
  }
  appendFaces(t, rows, step)
  t.events.sort((a, b) => a.from - b.from)
  return tracksSpec.parse(t)
}

// Track geometry within each shot. Near ties start a new track rather than guessing identity.
function appendFaces(t: Tracks, rows: Scan[], step: number) {
  const cuts = t.events
    .filter(
      (e) => e.lane === 'picture' && !['文字位置', '固定角标'].includes(e.motion) && e.from > 0,
    )
    .map((e) => e.from)
  const spans: { path: Key[]; height: number }[] = []
  let current: typeof spans = []
  let previous = -1
  for (const row of rows) {
    if (row.frame - previous > step * 1.5 || cuts.some((v) => v > previous && v <= row.frame))
      current = []
    previous = row.frame
    const next: typeof spans = []
    for (const box of row.faces ?? []) {
      const nearby = current
        .map((s, i) => {
          const a = s.path.at(-1)!,
            b = s.path.at(-2) ?? a
          const dx = box.x - a.x,
            dy = box.y - a.y
          return {
            i,
            error:
              Math.min(Math.hypot(dx, dy), Math.hypot(dx - a.x + b.x, dy - a.y + b.y)) +
              0.12 * Math.abs(Math.log(box.w / a.width)),
          }
        })
        .sort((a, b) => a.error - b.error)
      const best = nearby[0]
      let seq: (typeof spans)[number]
      if (
        best &&
        best.error < Math.max(0.05, Math.min(box.w, 0.19)) &&
        (!nearby[1] || nearby[1].error > best.error + 0.025)
      ) {
        seq = current.splice(best.i, 1)[0]
      } else {
        seq = { path: [], height: unit(box.h) }
        spans.push(seq)
      }
      seq.path.push({
        at: row.frame,
        x: unit(box.x),
        y: unit(box.y),
        angle: 0,
        width: Math.max(0.001, unit(box.w)),
      })
      next.push(seq)
    }
    current = next
  }
  for (const [i, { path, height }] of spans.entries()) {
    const p = path[0],
      last = path.at(-1)!
    const paired = path.filter((k) =>
      rows
        .find((r) => r.frame === k.at)
        ?.faces?.some(
          (b) => b.w > 1.4 * k.width && Math.abs(b.x - 0.5) < 0.27 && Math.abs(b.x - k.x) > 0.22,
        ),
    ).length
    const inset =
      p.width < 0.17 &&
      Math.min(p.x, 1 - p.x) > p.width * 0.84 &&
      Math.abs(p.x - 0.5) > 0.23 &&
      paired >= 2 &&
      paired >= 0.45 * path.length
    t.events.push({
      lane: inset ? 'sticker' : 'picture',
      label: (inset ? '边侧人脸候选 ' : '人脸位置 ') + (i + 1),
      origin: 'estimate',
      path,
      x: p.x,
      y: p.y,
      area: [p.width, height],
      from: p.at,
      to:
        path.length === 1
          ? null
          : Math.min(t.frames, last.at + step, cuts.find((x) => x > last.at) ?? Infinity),
      motion: '人脸位置',
      evidence: '只跟踪相邻画面的位置，未核实身份或是否为后期小窗。丢失或切镜会分段。',
      rule: '',
      use: false,
    })
  }
}
