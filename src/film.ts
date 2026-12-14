import { directionSpec, beatSpec, roleAt } from './direction.ts'
import { graphicSpec, takeSpec, routineSpec, rememberRoutine } from './graphics.ts'
import {
  formSpec,
  roleSpec,
  cueSpec,
  sceneSpec,
  signature,
  events,
  bind,
  type Scene,
} from './scene.ts'
import { z } from 'zod'
import { effectId } from './variety.ts'

export const FPS = 24
export const RATE = 48000
export const perFrame = RATE / FPS
const count = z.int().min(0).max(100000000)
const line = z.string().trim().max(240)
const name = z.string().trim().min(1).max(240)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const filename = name.refine(
  (n) => !/[\\/\x00-\x1f]/.test(n) && !['.', '..'].includes(n),
  '工程只保存素材文件名',
)
const ratio = z.enum(['16:9', '9:16', '1:1'])
const position = z.number().min(0).max(1)
const motion = z
  .strictObject({
    asset: effectId,
    follow: roleSpec.optional(),
    cue: cueSpec.optional(),
    start: position,
    end: position,
    x: position,
    y: position,
    scale: z.number().min(0.08).max(2),
  })
  .refine((e) => e.end > e.start, '动效时间占比错误')
const asset = (slot: string) => effectId.refine((s) => s.startsWith(slot + '.')).nullable()
export const styleSpec = z.strictObject({
  format: z.literal('edit-style/1'),
  name,
  ratio,
  fit: z.enum(['contain', 'cover']),
  accent: color,
  ink: color,
  font: z.enum(['sans', 'serif', 'mono']),
  size: z.number().min(0.03).max(0.09),
  baseline: z.number().min(0.14).max(0.92),
  subtitle: z.enum(['box', 'outline', 'marker']),
  title: asset('title'),
  transition: asset('cut'),
  sticker: asset('sticker'),
  emphasis: asset('fx'),
  rhythm: z.array(z.number().positive().max(3600)).max(120),
  notes: z.string().max(2000),
  scene: formSpec.optional(),
  routine: routineSpec.optional(),
  direction: directionSpec.optional(),
  pattern: z.array(motion).max(80).default([]),
})
export type FilmStyle = z.infer<typeof styleSpec>
export function blankStyle(): FilmStyle {
  return {
    format: 'edit-style/1',
    name: '我的风格',
    ratio: '16:9',
    fit: 'contain',
    accent: '#d6f677',
    ink: '#17181c',
    font: 'sans',
    size: 0.049,
    baseline: 0.84,
    subtitle: 'box',
    title: 'title.marker',
    transition: null,
    sticker: null,
    emphasis: null,
    rhythm: [],
    notes: '',
    pattern: [],
  }
}
export const sourceSpec = z.strictObject({
  file: filename,
  kind: z.enum(['video', 'image', 'voice']),
  frames: count.positive(),
  width: count,
  height: count,
  audio: z.boolean(),
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
})
export type Source = z.infer<typeof sourceSpec>
const gain = z.number().min(0).max(1)
const subtitle = z
  .strictObject({ from: count, to: count, text: line.min(1) })
  .refine((s) => s.to > s.from, '字幕区间无效')
export type Cue = z.infer<typeof subtitle>
const coord = z.number().min(0).max(1)
const element = z.strictObject({
  follow: roleSpec.optional(),
  cue: cueSpec.optional(),
  asset: effectId,
  from: count,
  to: count,
  text: line.optional(),
  alt: line.optional(),
  x: coord.default(0.5),
  y: coord.default(0.5),
  scale: z.number().min(0.08).max(2).default(1),
})
export const clipSpec = z.strictObject({
  id: name,
  source: filename,
  in: count,
  out: count,
  gain: gain.default(1),
  locked: z.boolean().default(false),
  beat: beatSpec.optional(),
  caption: line.default(''),
  highlight: line.max(32).default(''),
  scene: sceneSpec.optional(),
  graphics: z.array(graphicSpec).max(120).optional(),
  takes: z.array(takeSpec).max(256).optional(),
  layers: z.array(element).max(80).default([]),
  transition: asset('cut').optional(),
})
export type Clip = z.infer<typeof clipSpec>
export const filmSpec = z
  .strictObject({
    format: z.literal('edit-film/1'),
    kit: z
      .strictObject({
        project: z.string().regex(/^[a-z][a-z0-9-]{0,47}@\d+\.\d+\.\d+$/),
        release: z.string().regex(/^[0-9a-f]{64}$/),
      })
      .optional(),
    name,
    fps: z.literal(FPS),
    style: styleSpec,
    sources: z.array(sourceSpec).max(1000),
    clips: z.array(clipSpec).min(1).max(5000),
    voice: z.strictObject({ source: filename, gain }).optional(),
    subtitles: z.array(subtitle).max(50000).default([]),
    opening: line.default(''),
    closing: line.default(''),
  })
  .superRefine((m, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
    const sources = new Map(m.sources.map((s) => [s.file, s]))
    if (sources.size !== m.sources.length) fail('请给同名素材重新命名')
    if (new Set(m.clips.map((c) => c.id)).size !== m.clips.length) fail('镜头 ID 重复')
    for (const c of m.clips) {
      const src = sources.get(c.source)
      if (!src || src.kind === 'voice') fail('缺少画面素材 ' + c.source)
      else if (c.out <= c.in || (src.kind !== 'image' && c.out > src.frames))
        fail('剪辑超出素材范围 ' + c.source)
      if (c.scene) {
        const s = c.scene
        if (sources.get(s.image)?.kind !== 'image') fail('缺少主体图片 ' + s.image)
        if (c.in < s.start || c.out > s.start + s.frames) fail('剪辑超出镜头动作范围')
        if (s.plate) {
          const bg = sources.get(s.plate.background)
          if (
            !bg ||
            bg.kind === 'voice' ||
            (bg.kind === 'video' && s.plate.offset + s.frames > bg.frames) ||
            src?.kind !== 'video' ||
            s.start !== 0 ||
            s.plate.signature !== signature(s)
          )
            fail('底片参数已改变，请先解除底片并重新生成')
        }
      }
      for (const g of c.graphics ?? []) {
        if (g.image && sources.get(g.image)?.kind !== 'image') fail('缺少图层图片 ' + g.image)
        if (g.to > c.out - c.in) fail('图层超出镜头 ' + c.id)
      }
      for (const take of c.takes ?? []) {
        const audio = sources.get(take.file)
        if (
          audio?.kind !== 'voice' ||
          take.start + take.to - take.from > audio.frames + 1 ||
          take.to > c.out - c.in
        )
          fail('声音片段超出原文件或镜头 ' + take.file)
      }
      for (const v of c.layers) {
        if ((v.follow || v.cue) && !c.scene) fail('请先指定主体和落点')
        if (v.cue && c.scene && v.from !== Math.max(0, events(c.scene)[v.cue] - c.in))
          fail('动效起点与镜头事件不一致')
        if (v.from >= v.to || v.to > c.out - c.in) fail('动效超出镜头 ' + c.id)
      }
    }
    if (m.voice && sources.get(m.voice.source)?.kind !== 'voice') fail('缺少指定的口播文件')
    const duration = durationFrames(m)
    if (m.voice && (sources.get(m.voice.source)?.frames ?? 0) > duration + 1)
      fail('口播比成片长，请补足画面或缩短口播')
    for (let i = 0; i < m.subtitles.length; i++) {
      const cue = m.subtitles[i]
      if (cue.to > duration || (i > 0 && m.subtitles[i - 1].to > cue.from))
        fail('字幕重叠或超出成片，第 ' + (i + 1) + ' 句')
    }
  })
export type Film = z.infer<typeof filmSpec>
export function dimensions(s: FilmStyle): [number, number] {
  return s.ratio === '16:9' ? [1280, 720] : s.ratio === '9:16' ? [720, 1280] : [1080, 1080]
}
export function durationFrames(m: { clips: { in: number; out: number }[] }) {
  return m.clips.reduce((n, c) => n + c.out - c.in, 0)
}
export function timeline(m: Film) {
  let offset = 0
  return m.clips.map((c, i) => {
    const start = offset
    offset += c.out - c.in
    return { i, c, start, end: offset }
  })
}
export function locate(m: Film, frame: number) {
  const all = timeline(m)
  return all.find((x) => x.end > frame) ?? all[all.length - 1]
}
export function newClip(s: Source): Clip {
  return clipSpec.parse({ id: crypto.randomUUID(), source: s.file, in: 0, out: s.frames })
}
export function sequenceTakes(clips: Clip[], sources: Source[], files: Source[]) {
  const total = files.reduce((n, a) => n + a.frames, 0)
  const short = total - clips.reduce((n, c) => n + c.out - c.in, 0)
  if (short > 0) {
    const last = clips.at(-1)!
    if (
      last.locked ||
      last.scene ||
      !sources.some((v) => v.file === last.source && v.kind === 'image')
    )
      throw Error('画面不足以放下全部声音。请在末尾添加一张图片，或用 assemble 选取分句。')
    last.out += short
  }
  let i = 0,
    pos = 0
  for (const c of clips) {
    if (i === files.length) break
    if (c.locked || c.takes?.length)
      throw Error('镜头已有分段声音或已锁定，请先解除或用 assemble 排列声音')
    const len = c.out - c.in
    for (let from = 0; from < len && i < files.length; ) {
      const file = files[i],
        size = Math.min(file.frames - pos, len - from)
      ;(c.takes ??= []).push({ file: file.file, from, to: from + size, start: pos, gain: 1 })
      from += size
      pos += size
      if (pos === file.frames) {
        i++
        pos = 0
      }
    }
  }
}
export function newFilm(sources: Source[], style?: FilmStyle): Film {
  const video = sources.filter((x) => x.kind !== 'voice')
  if (!video.length) throw Error('至少需要一段视频或一张图片')
  const first = video[0],
    voice = sources.filter((x) => x.kind === 'voice')
  const clips = video.map(newClip)
  if (style?.direction)
    clips.forEach((c, i) => (c.beat = beatSpec.parse({ role: roleAt(i, clips.length) })))
  if (voice.length > 1) sequenceTakes(clips, sources, voice)
  const design = style ?? {
    ...blankStyle(),
    ratio: first.height > first.width ? '9:16' : first.width === first.height ? '1:1' : '16:9',
  }
  return filmSpec.parse({
    format: 'edit-film/1',
    name: first.file.replace(/\.[^.]+$/, '') || '新影片',
    fps: FPS,
    sources,
    style: design,
    clips,
    voice: voice.length === 1 ? { source: voice[0].file, gain: 1 } : undefined,
  })
}
export function rememberPattern(c: Clip): FilmStyle['pattern'] {
  const length = c.out - c.in
  return c.layers.map((v) => ({
    asset: v.asset,
    ...(v.follow ? { follow: v.follow } : {}),
    ...(v.cue ? { cue: v.cue } : {}),
    x: v.follow?.length ? 0.5 : v.x,
    y: v.follow?.length ? 0.5 : v.y,
    scale: v.scale,
    start: v.from / length,
    end: v.to / length,
  }))
}
export function applyPattern(c: Clip, s: FilmStyle) {
  if (c.locked) throw Error('请先解锁')
  const length = c.out - c.in
  const layers = s.pattern.flatMap(({ start, end, ...v }) => {
    if ((v.follow || v.cue) && !c.scene) return []
    const from = v.cue
      ? events(c.scene!)[v.cue] - c.in
      : Math.min(length - 1, Math.round(start * length))
    const to = Math.min(
      length,
      v.cue
        ? from + Math.max(1, Math.round((end - start) * length))
        : Math.max(from + 1, Math.round(end * length)),
    )
    return to <= 0 || from >= length ? [] : [{ ...v, from: Math.max(0, from), to }]
  })
  if (layers.length || !s.pattern.length) c.layers = layers
  return layers.length
}
export function unbake(c: Clip) {
  if (c.locked) throw Error('请先解锁')
  const plate = c.scene?.plate
  if (!plate || !c.scene) return
  c.source = plate.background
  c.in += plate.offset
  c.out += plate.offset
  c.scene.start += plate.offset
  delete c.scene.plate
}
export function setScene(c: Clip, s: Scene | undefined) {
  if (c.locked) throw Error('请先解锁')
  c.scene = s
  c.layers = c.layers.flatMap((v) => {
    if (!s) return v.follow || v.cue ? [] : [v]
    if (!v.cue) return [v]
    const from = events(s)[v.cue] - c.in,
      to = Math.min(c.out - c.in, from + v.to - v.from)
    return to > Math.max(0, from) ? [{ ...v, from: Math.max(0, from), to }] : []
  })
}
export function bindClip(c: Clip, input: unknown, style: FilmStyle, pattern = false) {
  unbake(c)
  setScene(c, bind(c.in, c.out - c.in, input, style.scene))
  if (pattern && style.pattern.length) applyPattern(c, style)
}
export function revise(
  m: Film,
  index: number,
  op: 'split' | 'remove' | 'left' | 'right' | 'duplicate' | 'trim',
  a = 0,
  b = 0,
) {
  const f = structuredClone(m)
  const c = f.clips[index]
  if (!c || c.locked) throw Error('请先解锁镜头')
  if (op === 'left' || op === 'right') {
    const j = index + (op === 'left' ? -1 : 1)
    if (!f.clips[j] || f.clips[j].locked) throw Error('此处不能移动')
    ;[f.clips[index], f.clips[j]] = [f.clips[j], c]
  } else if (op === 'remove') {
    f.clips.splice(index, 1)
  } else if (op === 'duplicate') {
    f.clips.splice(index + 1, 0, { ...structuredClone(c), id: crypto.randomUUID() })
  } else {
    const range = (from: number, to: number): Clip => ({
      ...c,
      in: from,
      out: to,
      beat: c.beat
        ? { ...c.beat, offset: c.beat.offset + from - c.in, span: c.beat.span ?? c.out - c.in }
        : undefined,
      graphics: c.graphics?.flatMap((v) => {
        const a = Math.max(from - c.in, v.from),
          b = Math.min(to - c.in, v.to)
        return a >= b
          ? []
          : [
              {
                ...v,
                offset: (v.offset ?? 0) + a - v.from,
                duration: v.duration ?? v.to - v.from,
                from: a + c.in - from,
                to: b + c.in - from,
              },
            ]
      }),
      takes: c.takes?.flatMap((v) => {
        const a = Math.max(from - c.in, v.from),
          b = Math.min(to - c.in, v.to)
        return a >= b
          ? []
          : [{ ...v, start: v.start + a - v.from, from: a + c.in - from, to: b + c.in - from }]
      }),
      layers: c.layers.flatMap((v) => {
        const start = Math.max(v.from + c.in, from),
          end = Math.min(v.to + c.in, to)
        return start >= end ? [] : [{ ...v, from: start - from, to: end - from }]
      }),
    })
    if (op === 'trim') f.clips[index] = range(a, b)
    else {
      if (a <= c.in || a >= c.out) throw Error('请把播放头放在镜头中间')
      f.clips.splice(index, 1, range(c.in, a), {
        ...range(a, c.out),
        id: crypto.randomUUID(),
        highlight: '',
        transition: null,
      })
    }
  }
  const verified = filmSpec.parse(f)
  const starts = new Map(timeline(verified).map((x) => [x.c.id, x.start]))
  for (const old of timeline(m))
    if (old.c.locked && starts.get(old.c.id) !== old.start)
      throw Error('此操作会移动已锁定镜头，请先解锁')
  return verified
}
export function toFrames(sec: number) {
  return Math.round(sec * FPS)
}
export function parseSrt(text: string) {
  const entries = text
    .trim()
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
  const ms = (x: string) => {
    const [h, m, s, f] = x.split(/[:,.]/).map(Number)
    return toFrames(h * 3600 + m * 60 + s + f / 1000)
  }
  return entries.map((part, i) => {
    const m = part.match(
      /^(?:\d+\n)?(\d+:\d\d:\d\d[,.]\d{3})\s+-->\s+(\d+:\d\d:\d\d[,.]\d{3})[^\n]*\n([\s\S]*)$/,
    )
    if (!m) throw Error('第 ' + (i + 1) + ' 段 SRT 不能识别')
    return subtitle.parse({ from: ms(m[1]), to: ms(m[2]), text: m[3].replace(/\s*\n\s*/g, ' ') })
  })
}
export function message(e: unknown) {
  if (e instanceof z.ZodError) {
    const issue = e.issues[0]
    return (issue.path.length ? issue.path.join('.') + ' · ' : '') + issue.message
  }
  return e instanceof Error ? e.message : String(e)
}

// Learn only portable editorial decisions. Raw words, IDs and source references stay in the film.
export function fromFilm(m: Film): FilmStyle {
  const source =
    m.clips.find((c) => c.scene && c.layers.length) ?? m.clips.find((c) => c.layers.length)
  const arranged = m.clips.find((c) => c.graphics?.some((g) => g.role))
  const pattern = m.style.pattern.length ? m.style.pattern : source ? rememberPattern(source) : []
  return styleSpec.parse({
    ...m.style,
    routine:
      m.style.routine ??
      (arranged ? rememberRoutine(arranged.graphics!, arranged.out - arranged.in) : undefined),
    scene: source?.scene?.form ?? m.clips.find((c) => c.scene)?.scene?.form ?? m.style.scene,
    pattern,
    rhythm:
      m.clips.length === 1
        ? m.style.rhythm
        : m.clips.slice(0, 120).map((c) => Math.min(3600, +((c.out - c.in) / FPS).toFixed(3))),
  })
}
export function beforeRough(m: Film) {
  if (
    m.clips.some(
      (c) => c.locked || c.layers.length || c.scene || c.graphics?.length || c.takes?.length,
    ) ||
    m.subtitles.length ||
    m.voice
  )
    throw Error('已有锁定、定时元素、口播或时间码字幕，请在加入这些内容前做粗剪')
}
