import { joinPlan, cutNames } from './joins.ts'
import { roleNames, soundNames, phase, labels } from './direction.ts'
import { soundCue } from './stage.ts'
import { slot, move, routineSpec } from './graphics.ts'
import { evaluate, events, formSpec, cueSpec, pathSpec, roleSpec, type Key } from './scene.ts'
import { z } from 'zod'
import { FPS, durationFrames, fromFilm, styleSpec, timeline, type Film } from './film.ts'
import { effectId, type Asset } from './variety.ts'

export const lanes = {
  picture: '主画面',
  caption: '字幕',
  title: '花字',
  sticker: '贴纸 / 小窗',
  fx: '动效',
  cut: '转场',
  audio: '声音',
}
export type Lane = keyof typeof lanes
export const origins = { project: '工程', estimate: '推测', observation: '观察', review: '已校对' }
const frame = z.int().min(0).max(100000000)
const unit = z.number().min(0).max(1)
const label = z.string().trim().min(1).max(300)
export const eventSpec = z
  .strictObject({
    lane: z.enum(Object.keys(lanes) as Lane[]),
    from: frame,
    to: frame.nullable(),
    label,
    origin: z.enum(['project', 'estimate', 'observation', 'review']),
    // What was seen stays here. Only an explicitly selected rule or asset leaves the breakdown.
    evidence: z.string().max(600).default(''),
    motion: z.string().max(240).default(''),
    x: unit.optional(),
    y: unit.optional(),
    scale: z.number().min(0.08).max(2).optional(),
    area: z.tuple([unit, unit]).optional(),
    asset: effectId.optional(),
    path: pathSpec.optional(),
    form: formSpec.optional(),
    role: slot.optional(),
    entrance: move.optional(),
    follow: roleSpec.optional(),
    cue: cueSpec.optional(),
    rule: z.string().trim().max(300).default(''),
    use: z.boolean().default(false),
  })
  .superRefine((e, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (e.to !== null && e.to <= e.from) fail('退场必须晚于入场')
    if (e.asset && !e.asset.startsWith(e.lane + '.')) fail('元素与轨道不匹配')
    if (e.use && (e.origin === 'estimate' || e.origin === 'observation' || e.to === null))
      fail('请先核对分类和入出点')
    if (e.use && !e.asset && !e.rule && !e.form && !e.role) fail('请指定复用组件或写一条使用规则')
  })
export type TrackEvent = z.infer<typeof eventSpec>
export const tracksSpec = z
  .strictObject({
    format: z.literal('edit-tracks/1'),
    fps: z.literal(FPS),
    frames: frame.positive(),
    offset: frame.default(0),
    step: frame.default(0),
    style: styleSpec,
    events: z.array(eventSpec).max(100000),
  })
  .superRefine((t, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
    for (const e of t.events)
      if (e.from >= t.frames || (e.to !== null && e.to > t.frames)) fail('事件超出参考区间')
    if (t.events.filter((e) => e.use && e.asset && e.lane !== 'cut').length > 80)
      fail('一组搭配最多 80 项，请缩小选区')
  })
export type Tracks = z.infer<typeof tracksSpec>
export function styleFromTracks(src: Tracks) {
  const { events, style, frames } = tracksSpec.parse(src)
  const shots = events
    .filter(
      (e) =>
        e.lane === 'picture' &&
        !e.evidence.startsWith('独立图层') &&
        !['文字位置', '人脸位置', '固定角标'].includes(e.motion) &&
        e.to !== null,
    )
    .sort((a, b) => a.from - b.from)
  if (
    shots.length > 1 &&
    shots[shots.length - 1].to === frames &&
    shots.every((s, i) => s.from === (i ? shots[i - 1].to : 0))
  ) {
    style.rhythm = shots
      .slice(0, 120)
      .map((e) => Math.min(3600, +((e.to! - e.from) / FPS).toFixed(3)))
  }
  const chosen = events.filter((e) => e.use)
  const beats = chosen.filter((v) => v.role).sort((a, b) => a.from - b.from)
  if (beats.length) {
    const shot = shots.find(
      (p) => p.from <= beats[0].from && p.to! >= Math.max(...beats.map((b) => b.to!)),
    )
    const origin = shot?.from ?? beats[0].from
    const len = (shot?.to ?? Math.max(...beats.map((b) => b.to!))) - origin
    style.routine = routineSpec.parse({
      component: 'reveal@1',
      accent: style.accent,
      rim: style.ink,
      steps: beats.map((b) => ({
        role: b.role,
        start: (b.from - origin) / len,
        end: (b.to! - origin) / len,
        motion:
          b.entrance ?? (b.role === 'focus' ? 'draw' : b.role === 'punch' ? 'stamp' : 'slide'),
      })),
    })
  }
  const form = chosen.find((e) => e.form)?.form
  if (form) style.scene = form
  const layers = chosen.filter((e) => e.asset && e.lane !== 'cut')
  const mapped = chosen.find((e) => e.lane === 'cut' && e.asset)
  if (mapped) style.transition = mapped.asset!
  if (layers.length) {
    const bounds = chosen.filter((e) => e.form || layers.includes(e))
    const first = Math.min(...bounds.map((e) => e.from))
    const end = Math.max(...bounds.map((e) => e.to!))
    style.pattern = layers.map((e) => ({
      asset: e.asset!,
      follow: e.follow,
      cue: e.cue,
      start: (e.from - first) / (end - first),
      end: (e.to! - first) / (end - first),
      x: e.follow ? 0.5 : (e.x ?? 0.5),
      y: e.follow ? 0.5 : (e.y ?? (e.lane === 'caption' ? style.baseline : 0.5)),
      scale: e.scale ?? 0.7,
    }))
  }
  style.notes = [...new Set([style.notes, ...chosen.map((e) => e.rule)].filter(Boolean))].join('\n')
  return styleSpec.parse(style)
}

// A film stores its own edit decisions. Derive actual scene ranges in the output clock;
// never attribute an inferred layer inside a flattened source clip to the project.
export function projectTracks(m: Film, assets: Asset[]): Tracks {
  const total = durationFrames(m)
  const result: TrackEvent[] = []
  const pieces = timeline(m),
    defs = new Map(assets.map((a) => [a.id, a]))
  const add = (
    lane: Lane,
    from: number,
    to: number,
    label: string,
    props: Partial<TrackEvent> = {},
  ) => {
    if (to > from)
      result.push(eventSpec.parse({ lane, from, to, label, origin: 'project', ...props }))
  }
  const head = m.opening ? Math.min(2 * FPS, Math.max(1, Math.floor(total * 0.3))) : 0
  const tail = m.closing ? Math.min(2 * FPS, Math.max(1, Math.floor(total * 0.3))) : 0
  if (head) add('title', 0, head, m.opening, { evidence: '片头标题', x: 0.5, y: 0.5 })
  if (tail) add('title', total - tail, total, m.closing, { evidence: '片尾落款', x: 0.5, y: 0.5 })
  const sources = new Map(m.sources.map((a) => [a.file, a]))
  const sub = (from: number, to: number, txt: string) =>
    add('caption', from, to, txt, { x: 0.5, y: m.style.baseline, evidence: '对白字幕' })
  for (const cue of m.subtitles) sub(cue.from, cue.to, cue.text)
  let cursor = 0
  for (const { i, c, start, end } of pieces) {
    add('picture', start, end, '镜头 ' + (i + 1), {
      evidence: '源片第 ' + c.in + ' 至 ' + (c.out - 1) + ' 帧',
    })
    if (m.style.direction && c.beat) {
      const d = m.style.direction,
        t = phase(d, c.beat, end - start)
      const reason = roleNames[c.beat.role] + ' · ' + d.story.intent
      if (c.beat.text) add('title', start + t.label, end, c.beat.text, { evidence: reason })
      if (d.motion.amount)
        add('fx', start, end, labels[d.visual] + ' · ' + roleNames[c.beat.role], {
          evidence: reason,
        })
      const join = joinPlan(m, i),
        cut = c.beat.cut ?? d.edit.cut
      if (join) {
        const stop = Math.min(end, start + join.start + join.frames)
        add('cut', start, stop, cutNames[join.kind], { evidence: reason })
        if (d.audio.gain && c.beat.sound !== 'none')
          add('audio', start, stop, '转场 · ' + cutNames[join.kind], { evidence: reason })
      } else if (i && ['snap', 'shutter', 'wedge'].includes(cut) && d.motion.amount && t.offset < 6)
        add('cut', start, Math.min(end, start + 6 - t.offset), '入镜 · ' + labels[d.visual], {
          evidence: reason,
        })
      const cue = soundCue(m.style, c)
      if (cue)
        add('audio', start + cue.from, start + cue.to, soundNames[cue.sound], {
          evidence: '拟音 · ' + reason,
        })
    }
    for (const a of c.takes ?? [])
      if (a.gain)
        add('audio', start + a.from, start + a.to, '分段声音', {
          evidence: '源音频从第 ' + a.start + ' 帧开始',
        })
    for (const g of c.graphics ?? []) {
      const lane =
        g.role === 'reaction' || g.kind === 'image' || g.kind === 'circle'
          ? 'sticker'
          : g.kind === 'text' || g.kind === 'pill'
            ? 'title'
            : g.kind === 'focus' || g.kind === 'rule' || g.kind === 'burst' || g.kind === 'rail'
              ? 'fx'
              : 'picture'
      const path = g.path
        ?.map((k) => ({ ...k, at: k.at + start + g.from - (g.offset ?? 0) }))
        .filter((k) => k.at >= start + g.from && k.at < start + g.to)
      add(
        lane,
        start + g.from,
        start + g.to,
        g.text ||
          (g.role
            ? { focus: '重点标记', reaction: '反应窗', punch: '揭晓' }[g.role]
            : {
                paper: '背景',
                panel: '底板',
                image: '图片',
                circle: '小窗',
                crop: '局部放大',
                rule: '划线',
                burst: '爆炸框',
                rail: '轨道演示',
                focus: '圈选',
                text: '文字',
                pill: '标记',
              }[g.kind]),
        {
          role: g.role,
          entrance: g.motion,
          motion: g.motion,
          evidence: '独立图层 · ' + g.kind,
          x: g.x,
          y: g.y,
          area: [Math.min(g.w, 1), Math.min(g.h, 1)],
          path: path?.length ? path : undefined,
        },
      )
    }
    if (c.gain && sources.get(c.source)?.audio)
      add('audio', start, end, '原声', { evidence: '音量 ' + Math.round(c.gain * 100) + '%' })
    if (c.caption) {
      while (m.subtitles[cursor]?.to <= start) cursor++
      let pos = start
      for (let j = cursor; j < m.subtitles.length && m.subtitles[j].from < end; j++) {
        const cue = m.subtitles[j]
        sub(pos, cue.from, c.caption)
        pos = Math.max(pos, cue.to)
      }
      sub(pos, end, c.caption)
    }
    if (c.highlight) {
      const a = Math.max(head, start),
        b = Math.min(total - tail, end, start + Math.round(FPS * 2.5))
      const chosen = m.style.title && defs.get(m.style.title)
      const id = chosen && [...c.highlight].length <= chosen.max ? chosen.id : undefined
      add('title', a, b, c.highlight, {
        asset: id,
        x: 0.5,
        y: id ? 0.22 : 0.2,
        scale: 0.73,
        motion: id ? defs.get(id)?.name : '普通标题',
      })
      if (m.style.sticker)
        add('sticker', a, b, defs.get(m.style.sticker)!.name, {
          asset: m.style.sticker,
          x: 0.79,
          y: 0.57,
          scale: 0.49,
        })
      if (m.style.emphasis)
        add('fx', a, b, defs.get(m.style.emphasis)!.name, {
          asset: m.style.emphasis,
          x: 0.5,
          y: 0.22,
          scale: 0.78,
        })
    }
    if (c.scene) {
      const scene = c.scene,
        marks = events(scene)
      const bg = sources.get(c.source)!,
        image = sources.get(scene.image)!
      const path: Key[] = []
      for (let f = c.in; f < c.out; f++) {
        const { subject } = evaluate(scene, f)
        path.push({
          ...subject,
          x: Math.max(0, Math.min(1, subject.x)),
          y: Math.max(0, Math.min(1, subject.y)),
          width: Math.min(4, subject.width),
          at: start + f - c.in,
        })
      }
      const first = path[0]
      add('fx', start, end, '主体归位', {
        form: scene.form,
        path,
        x: first.x,
        y: first.y,
        area: [
          Math.min(1, first.width),
          Math.min(1, (first.width * bg.width * image.height) / (image.width * bg.height)),
        ],
        motion: '主体移动到目标位置，界面接管显示',
        evidence: '由镜头参数逐帧计算，落地后继续跟随目标。',
      })
      for (const [name, title] of [
        ['enter', '开始移动'],
        ['land', '主体落地'],
        ['takeover', '完成交接'],
      ] as const) {
        const f = marks[name]
        if (f >= c.in && f < c.out) {
          const pos = start + f - c.in,
            p = path[f - c.in]
          add('fx', pos, pos + 1, title, {
            cue: name,
            x: p.x,
            y: p.y,
            evidence: '镜头事件 · ' + name,
          })
        }
      }
    }
    for (const v of c.layers) {
      const a = defs.get(v.asset)
      add(
        v.asset.split('.')[0] as Lane,
        start + v.from,
        start + v.to,
        v.text || a?.name || v.asset,
        {
          asset: v.asset,
          follow: v.follow,
          cue: v.cue,
          x: v.x,
          y: v.y,
          scale: v.scale,
          motion: a?.name,
          evidence: v.follow
            ? '跟随' + (v.follow === 'target' ? '目标' : '主体') + (v.cue ? ' · ' + v.cue : '')
            : v.alt
              ? '换成「' + v.alt + '」'
              : '镜头内元素',
        },
      )
    }
    const cut = c.transition === undefined ? m.style.transition : c.transition
    if (i && cut) {
      const prev = pieces[i - 1]
      const a = defs.get(cut)!
      const half = Math.min(
        Math.round((a.duration * FPS) / 2),
        Math.floor((prev.end - prev.start) / 2),
        Math.floor((end - start) / 2),
      )
      add('cut', start - half, start + half, a.name, {
        asset: cut,
        evidence: '切点在第 ' + start + ' 帧',
      })
    }
  }
  if (m.voice?.gain)
    add('audio', 0, Math.min(total, sources.get(m.voice.source)!.frames), '独立口播')
  return tracksSpec.parse({
    format: 'edit-tracks/1',
    fps: FPS,
    frames: total,
    style: { ...fromFilm(m), scene: undefined, routine: undefined, pattern: [] },
    events: result.sort((a, b) => a.from - b.from),
  })
}

// Match evidence is optional. Never infer object identity or an exact cut from image similarity alone.
export function addMatch(t: Tracks, path: Key[], aspect: number) {
  const a = path[0],
    b = path[path.length - 1]
  const shrank = b.width < a.width * 0.75
  const settle = path.findIndex(
    (_, i) =>
      i > 0 &&
      i + 2 < path.length &&
      path
        .slice(i)
        .every(
          (p) =>
            Math.abs(p.width - b.width) < 0.18 * b.width && Math.hypot(p.x - b.x, p.y - b.y) < 0.12,
        ),
  )
  const land = settle > 0 ? path[settle].at : 0,
    span = b.at - a.at
  const dock = shrank && land > a.at && land < b.at
  const event = eventSpec.parse({
    lane: 'fx',
    from: a.at,
    to: Math.min(t.frames, b.at + Math.max(t.step, 1)),
    label: dock ? '疑似主体归位' : '相似图像轨迹',
    origin: 'estimate',
    path,
    x: a.x,
    y: a.y,
    area: [Math.min(1, a.width), Math.min(1, a.width * aspect)],
    motion: dock ? '主体缩小后位置趋于稳定' : '相似图像在多个采样点出现',
    evidence:
      '模板匹配 ' +
      path.length +
      ' 次。' +
      (dock ? '候选落点在第 ' + land + ' 帧。' : '') +
      '请核对主体、落点和遮挡。',
    form: dock
      ? {
          enter: 0,
          land: (land - a.at) / (Math.min(t.frames, b.at + Math.max(t.step, 1)) - a.at - 1),
          takeover: 1,
        }
      : undefined,
  })
  t.events.push(event)
  t.events.sort((a, b) => a.from - b.from)
  return tracksSpec.parse(t)
}
