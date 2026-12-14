import { beatSpec, labels, recipes, roleAt, roles, type Mode, phase } from './direction.ts'
import { blankStyle, filmSpec, styleSpec, type Film, type Clip, type FilmStyle } from './film.ts'

export function preset(mode: Mode, ratio: FilmStyle['ratio'] = '16:9'): FilmStyle {
  const d = recipes[mode]
  const [accent, ink] = {
    comedy: ['#ffe24b', '#181328'],
    case: ['#ff923e', '#0c171d'],
    chapter: ['#f9dd9b', '#652532'],
    rush: ['#ff1837', '#080808'],
  }[mode]
  return styleSpec.parse({
    ...blankStyle(),
    ratio,
    fit: 'cover',
    name: labels[mode],
    direction: d,
    title: null,
    accent,
    ink,
    font: mode === 'chapter' ? 'serif' : mode === 'case' ? 'mono' : 'sans',
    subtitle: mode === 'rush' ? 'marker' : 'outline',
    rhythm: d.story.order.map((r) => d.edit.lengths[r] / 24),
    notes: d.story.intent,
  })
}
// Re-cut only an explicitly requested, clean four-shot sequence. A layer, voice,
// subtitle or lock may refer to absolute time. Never guess how to retime it.
export function canStage(m: Film) {
  return (
    !m.voice &&
    !m.subtitles.length &&
    m.clips.length === 4 &&
    m.clips.every(
      (c) =>
        !c.locked &&
        !c.takes?.length &&
        !c.layers.length &&
        !c.graphics?.length &&
        !c.scene &&
        !c.beat?.span,
    ) &&
    new Set(m.clips.map((c, i) => c.beat?.role ?? roles[i])).size === 4
  )
}
export function stage(m: Film, style: FilmStyle, reorder = false): Film {
  const f = structuredClone(m)
  f.style = styleSpec.parse(style)
  const d = f.style.direction
  if (!d) return filmSpec.parse(f)
  if (reorder && !canStage(f))
    throw Error('重排需要四个角色各一镜。请先处理锁定、分割、图层、独立口播或字幕。')
  f.clips.forEach((c, i) => {
    if (!c.beat) c.beat = beatSpec.parse({ role: roleAt(i, f.clips.length) })
  })
  if (reorder) {
    f.clips = d.story.order.map((role) => {
      const c = f.clips.find((c) => c.beat!.role === role)!
      const source = f.sources.find((s) => s.file === c.source)!
      c.out =
        c.in + Math.min(d.edit.lengths[role], source.kind === 'image' ? Infinity : c.out - c.in)
      return c
    })
  }
  return filmSpec.parse(f)
}
export function soundCue(s: FilmStyle, c: Clip) {
  const d = s.direction
  if (!d?.audio.gain || !c.beat) return
  const len = c.out - c.in
  const t = phase(d, c.beat, len)
  if (t.sound === 'none' || t.end <= 0 || t.hit >= len) return
  return { ...t, gain: d.audio.gain, from: Math.max(0, t.hit), to: Math.min(len, t.end) }
}
