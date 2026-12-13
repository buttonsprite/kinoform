import { z } from 'zod'

// Coordinates belong to the uncropped background. Angles use radians, width is relative to its width.
const unit = z.number().min(0).max(1)
const frame = z.int().min(0).max(100000000)
export const poseSpec = z.strictObject({
  x: unit,
  y: unit,
  width: z.number().positive().max(4),
  angle: z.number().min(-32).max(32).default(0),
})
export const keySpec = poseSpec.extend({ at: frame })
export const pathSpec = z
  .array(keySpec)
  .min(1)
  .max(14400)
  .refine((p) => p.every((v, i) => !i || v.at > p[i - 1].at), '目标关键帧必须递增')
export type Pose = z.infer<typeof poseSpec>
export type Key = z.infer<typeof keySpec>
export const roleSpec = z.enum(['subject', 'target'])
export const cueSpec = z.enum(['enter', 'land', 'takeover'])
export type CueName = z.infer<typeof cueSpec>
// A form cannot contain filenames, project coordinates, scripts or arbitrary URLs.
export const formSpec = z
  .strictObject({
    component: z.literal('dock@1').default('dock@1'),
    enter: unit.default(0.1),
    land: unit.default(0.6),
    takeover: unit.default(0.7),
    curve: z.enum(['smooth', 'linear', 'out']).default('smooth'),
    arc: z.number().min(-1).max(1).default(0.1),
    corner: z.number().min(0).max(0.5).default(0.08),
    finish: z.enum(['plain', 'gloss', 'paper']).default('plain'),
    // Relative corrections to the default flight, portable across source sizes.
    path: z
      .array(
        z.strictObject({
          t: z.number().gt(0).lt(1),
          x: z.number().min(-1).max(1),
          y: z.number().min(-1).max(1),
          turn: z.number().min(-12).max(12).default(0),
          zoom: z.number().min(0.05).max(5).default(1),
        }),
      )
      .max(120)
      .default([]),
  })
  .refine(
    (p) =>
      p.enter < p.land &&
      p.land < p.takeover &&
      p.path.every((v, i) => !i || v.t > p.path[i - 1].t),
    '检查动作时序与路径关键帧',
  )
export type Form = z.infer<typeof formSpec>
const file = z
  .string()
  .min(1)
  .max(240)
  .refine((v) => !/[\\/\x00-\x1f]/.test(v) && !['.', '..'].includes(v))
export const bindingSpec = z.strictObject({
  image: file,
  origin: poseSpec.default({ x: 0.5, y: 0.44, width: 0.55, angle: 0 }),
  target: pathSpec,
  form: formSpec.optional(),
})
export const sceneSpec = bindingSpec
  .extend({
    format: z.literal('kino-scene/1'),
    start: frame,
    frames: z.int().min(3).max(14400),
    form: formSpec,
    plate: z
      .strictObject({ background: file, offset: frame, signature: z.string().max(2000000) })
      .optional(),
  })
  .superRefine((s, ctx) => {
    const e = events(s)
    if (e.enter >= e.land || e.land >= e.takeover || s.target.at(-1)!.at >= s.frames)
      ctx.addIssue({ code: 'custom', message: '镜头时长不足或目标关键帧越界' })
  })
export type Scene = z.infer<typeof sceneSpec>
export function events(s: { form: Form; start: number; frames: number }) {
  const at = (t: number) => s.start + Math.round(t * (s.frames - 1))
  return { enter: at(s.form.enter), land: at(s.form.land), takeover: at(s.form.takeover) }
}
export function bind(start: number, frames: number, input: unknown, style?: Form): Scene {
  const p = bindingSpec.parse(input)
  return sceneSpec.parse({
    ...p,
    format: 'kino-scene/1',
    start,
    frames,
    form: p.form ?? style ?? {},
  })
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const clamp = (t: number) => Math.min(1, Math.max(0, t))
function mix(a: Pose, b: Pose, t: number): Pose {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    width: lerp(a.width, b.width, t),
    angle: lerp(a.angle, b.angle, t),
  }
}
export function sample(keys: Key[], n: number): Pose {
  let lo = 0,
    hi = keys.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (keys[mid].at < n) lo = mid + 1
    else hi = mid
  }
  const a = keys[Math.max(0, lo - 1)],
    b = keys[lo]
  return mix(a, b, clamp((n - a.at) / (b.at - a.at || 1)))
}
export function evaluate(s: Scene, n: number) {
  const target = sample(s.target, n - s.start),
    e = events(s),
    f = s.form
  const u = clamp((n - e.enter) / (e.land - e.enter))
  const t = f.curve === 'smooth' ? u * u * (3 - 2 * u) : f.curve === 'out' ? 1 - (1 - u) ** 3 : u
  const subject = mix(s.origin, target, t)
  if (u > 0 && u < 1) {
    subject.y -= Math.sin(t * Math.PI) * f.arc
    const zero = { t: 0, x: 0, y: 0, turn: 0, zoom: 1 }
    let a = zero,
      b = { ...zero, t: 1 }
    for (const point of f.path) {
      if (point.t >= u) {
        b = point
        break
      }
      a = point
    }
    const p = (u - a.t) / (b.t - a.t)
    subject.x += lerp(a.x, b.x, p)
    subject.y += lerp(a.y, b.y, p)
    subject.angle += lerp(a.turn, b.turn, p)
    subject.width *= lerp(a.zoom, b.zoom, p)
  }
  const fade = clamp((n - e.land) / (e.takeover - e.land))
  return { subject, target, alpha: 1 - fade * fade * (3 - 2 * fade) }
}
export function signature(s: Scene) {
  const { plate, ...args } = s
  return JSON.stringify([plate?.background, plate?.offset, args])
}
export function anchors(s: Scene) {
  return {
    format: 'kino-anchors/1',
    fps: 24,
    events: events(s),
    start: s.start,
    frames: Array.from({ length: s.frames }, (_, i) => evaluate(s, s.start + i)),
  }
}
