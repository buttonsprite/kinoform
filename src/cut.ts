import { z } from 'zod'
import {
  blankStyle,
  clipSpec,
  filmSpec,
  styleSpec,
  sourceSpec,
  FPS,
  type Source,
  type Film,
} from './film.ts'
import { applyRoutine, rolesSpec } from './graphics.ts'

const row = clipSpec.extend({
  id: z.string().optional(),
  in: z.int().nonnegative().default(0),
  roles: rolesSpec.optional(),
  cues: z
    .array(
      z.strictObject({ from: z.int().nonnegative(), to: z.int().positive(), text: z.string() }),
    )
    .default([]),
})
export const cutSpec = z.strictObject({
  format: z.literal('kino-cut/1'),
  name: z.string().trim().min(1),
  style: styleSpec.optional(),
  clips: z.array(row).min(1).max(5000),
})
type Cut = z.infer<typeof cutSpec>
export function dependencies(input: Cut) {
  const files = new Set<string>()
  for (const c of input.clips) {
    const insert = (name?: string) => {
      if (name) files.add(sourceSpec.shape.file.parse(name))
    }
    insert(c.source)
    insert(c.scene?.image)
    insert(c.scene?.plate?.background)
    insert(c.roles?.reaction?.image)
    for (const g of c.graphics ?? []) insert(g.image)
    for (const a of c.takes ?? []) insert(a.file)
  }
  return [...files]
}
export function assemble(input: Cut, sources: Source[], kit?: Film['kit']) {
  let total = 0
  const subtitles: Film['subtitles'] = []
  const first = sources.find((s) => s.file === input.clips[0].source)!
  const style = input.style ?? {
    ...blankStyle(),
    ratio: first.height > first.width ? '9:16' : '16:9',
  }
  const clips = input.clips.map(({ roles, cues, ...c }, i) => {
    const span = c.out - c.in
    for (const cue of cues) {
      if (cue.to > span) throw Error('字幕超出镜头 ' + (i + 1))
      subtitles.push({ ...cue, from: total + cue.from, to: total + cue.to })
    }
    total += span
    if (roles) {
      if (!style.routine) throw Error('请先指定风格中的动作组合')
      c.graphics = [...(c.graphics ?? []), ...applyRoutine(style.routine, roles, span)]
    }
    return { ...c, id: c.id ?? 'shot-' + (i + 1) }
  })
  return filmSpec.parse({
    format: 'edit-film/1',
    fps: FPS,
    kit,
    name: input.name,
    style,
    sources,
    clips,
    subtitles,
  })
}
