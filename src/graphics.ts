import { z } from 'zod'
import { pathSpec } from './scene.ts'
const unit = z.number().min(0).max(1)
const frame = z.int().min(0).max(100000000)
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/)
export const slot = z.enum(['focus', 'reaction', 'punch'])
const label = z.string().trim().max(140)
export const move = z.enum([
  'none',
  'slide',
  'pop',
  'rise',
  'stamp',
  'wipe',
  'drift',
  'tilt',
  'type',
  'draw',
])
const pose = z.strictObject({
  x: unit,
  y: unit,
  w: z.number().positive().max(2),
  h: z.number().positive().max(2),
})
export const graphicSpec = z
  .strictObject({
    kind: z.enum([
      'paper',
      'panel',
      'text',
      'image',
      'circle',
      'focus',
      'crop',
      'rule',
      'rail',
      'burst',
      'pill',
    ]),
    from: frame,
    to: frame,
    offset: frame.optional(),
    duration: frame.positive().optional(),
    x: unit.default(0.5),
    y: unit.default(0.5),
    w: z.number().positive().max(3).default(0.9),
    h: z.number().positive().max(2).default(0.1),
    angle: z.number().min(-180).max(180).default(0),
    color: color.optional(),
    ink: color.optional(),
    opacity: unit.default(1),
    image: z.string().min(1).max(240).optional(),
    text: label.optional(),
    zoom: z.boolean().optional(),
    weight: z.number().min(100).max(1000).optional(),
    face: z.enum(['bold', 'serif', 'mono', 'normal', 'outline', 'ink']).default('bold'),
    align: z.enum(['center', 'left', 'right']).default('center'),
    motion: move.default('none'),
    speed: z.int().min(1).max(120).default(7),
    out: z.int().min(0).max(120).default(0),
    crop: pose.optional(),
    path: pathSpec.optional(),
    role: slot.optional(),
    points: z
      .array(z.strictObject({ name: label, at: unit }))
      .max(6)
      .optional(),
  })
  .superRefine((v, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (v.to <= v.from || (v.duration ?? Infinity) < (v.offset ?? 0) + v.to - v.from)
      fail('图层时长无效')
    if (['image', 'circle'].includes(v.kind) && !v.image) fail('请提供图片名')
    if (['text', 'pill'].includes(v.kind) && !v.text) fail('请提供文字')
    if (v.kind === 'crop' && !v.crop) fail('请选择画面裁切区域')
    if (v.kind === 'rail' && !v.points?.length) fail('请提供时间线标记')
  })
export type Graphic = z.infer<typeof graphicSpec>
export const takeSpec = z
  .strictObject({
    file: z.string().min(1).max(240),
    start: frame.default(0),
    from: frame.default(0),
    to: frame,
    gain: unit.default(1),
  })
  .refine((a) => a.to > a.from, '口播时长无效')
export const routineSpec = z
  .strictObject({
    component: z.literal('reveal@1'),
    steps: z
      .array(z.strictObject({ role: slot, start: unit, end: unit, motion: move }))
      .min(1)
      .max(3),
    zoom: z.boolean().optional(),
    accent: color.default('#ffcf46'),
    rim: color.default('#251f38'),
  })
  .refine(
    (s) =>
      s.steps.every((a, i) => a.start < a.end && (!i || a.start >= s.steps[i - 1].start)) &&
      new Set(s.steps.map((s) => s.role)).size === s.steps.length,
    '检查角色、入场顺序和结束时间',
  )
export type Routine = z.infer<typeof routineSpec>
export const rolesSpec = z.strictObject({
  focus: pose.extend({ path: pathSpec.optional() }).optional(),
  reaction: pose.extend({ image: z.string().min(1) }).optional(),
  punch: pose.extend({ text: label.min(1), angle: z.number().default(-6) }).optional(),
})
// The project supplies all geometry, images and words. Omitted roles are deliberately silent.
export function applyRoutine(r: Routine, input: unknown, length: number) {
  const values = rolesSpec.parse(input),
    out: Graphic[] = []
  for (const step of r.steps) {
    const role = step.role,
      binding = values[role]
    if (!binding) continue
    const from = Math.min(length - 1, Math.round(step.start * length)),
      to = Math.min(length, Math.max(from + 1, Math.round(step.end * length)))
    const kind = role === 'focus' ? 'focus' : role === 'reaction' ? 'circle' : 'text'
    out.push(
      graphicSpec.parse({
        role,
        from,
        to,
        kind,
        ...binding,
        ...(role === 'focus' ? { zoom: r.zoom } : {}),
        face: 'outline',
        motion: step.motion,
        speed: role === 'punch' ? 6 : 8,
        color: r.accent,
        ink: r.rim,
        out: 3,
      }),
    )
  }
  return out
}
export function rememberRoutine(items: Graphic[], length: number): Routine | undefined {
  const placed = items.filter((v) => v.role).sort((a, b) => a.from - b.from)
  if (!placed.length) return
  const color = placed.find((v) => v.role === 'reaction') ?? placed[0]
  return routineSpec.parse({
    component: 'reveal@1',
    zoom: placed.find((v) => v.role === 'focus')?.zoom,
    accent: color.color,
    rim: color.ink,
    steps: placed.map((v) => ({
      role: v.role,
      start: v.from / length,
      end: v.to / length,
      motion: v.motion,
    })),
  })
}
