import { z } from 'zod'
import { varietyFields, checkKit, lookShape, arrangement, type Look } from './variety.ts'

const ref = z.string().regex(/^[a-z][a-z0-9-]{0,47}@\d{1,6}\.\d{1,6}\.\d{1,6}$/)
const phrase = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u)
const field = z.strictObject({ label: phrase, max: z.int().min(1).max(12) })
export const keys = ['topic', 'guess', 'answer'] as const
export type Key = (typeof keys)[number]
export type Copy = Record<Key, string>
const copy = z.strictObject({ topic: phrase, guess: phrase, answer: phrase })
export const recipeShape = z
  .strictObject({
    id: ref,
    name: phrase,
    author: phrase,
    kind: z.enum(['reveal', 'revision']),
    fps: z.literal(24),
    frames: z.int().min(48).max(360),
    cue: z.strictObject({ strike: z.int().positive(), reveal: z.int(), hold: z.int() }),
    fields: z.strictObject({ topic: field, guess: field, answer: field }),
  })
  .refine(
    ({ frames, cue: c }) => c.strike < c.reveal && c.reveal < c.hold && c.hold < frames,
    '动作顺序或总帧数有误',
  )
const color = z.string().regex(/^#[\da-f]{6}$/i)
const classic = z.strictObject({
  id: ref,
  name: phrase,
  layout: z.enum(['notebook', 'news']),
  colors: z.strictObject({ paper: color, ink: color, spot: color, accent: color }),
  components: z.strictObject({
    strike: z.enum(['pencil', 'strip']),
    reveal: z.enum(['marker', 'tear']),
  }),
})
const variety = z
  .strictObject({
    id: ref,
    name: phrase,
    ...varietyFields,
    colors: classic.shape.colors,
  })
  .refine(checkKit, '组件、手法或参考记录不一致')
export const styleShape = z.discriminatedUnion('layout', [classic, variety])
export const projectShape = z.strictObject({
  id: ref,
  title: phrase,
  creator: phrase,
  recipe: ref,
  style: ref,
  defaults: copy,
  editable: z
    .array(z.enum(keys))
    .max(3)
    .refine((xs) => new Set(xs).size === xs.length),
})
export const bundleShape = z
  .strictObject({
    format: z.literal(1),
    project: projectShape,
    recipe: recipeShape,
    style: styleShape,
  })
  .refine(
    (b) =>
      b.recipe.id === b.project.recipe &&
      b.style.id === b.project.style &&
      (b.recipe.kind !== 'revision' || b.style.layout === 'variety'),
    '项目引用的方案或风格不匹配',
  )
export type Bundle = z.infer<typeof bundleShape> & { look?: Look }
export function direct(b: Bundle, look?: Look): Bundle {
  if (!look) return b
  if (b.style.layout !== 'variety') throw Error('当前项目不支持额外的剪法')
  const { solo } = arrangement(b.style, look)
  return {
    ...b,
    look,
    recipe: solo ? { ...b.recipe, frames: Math.round(solo.duration * b.recipe.fps) } : b.recipe,
  }
}
export const ids = z
  .array(ref)
  .min(1)
  .refine((xs) => new Set(xs).size === xs.length)
const choices = z
  .array(phrase)
  .min(1)
  .max(100)
  .refine((xs) => new Set(xs).size === xs.length, '候选文案重复')
export const jobShape = z.strictObject({
  project: ref,
  release: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  customer: phrase.optional(),
  look: lookShape.optional(),
  set: copy.partial().default({}),
  vary: z.strictObject({ topic: choices, guess: choices, answer: choices }).partial().default({}),
})
export type Job = z.infer<typeof jobShape>
export function validateCopy(b: Bundle, value: Copy) {
  const data = copy.parse(value)
  for (const k of keys) {
    const f = b.recipe.fields[k]
    if ([...data[k]].length > f.max) throw Error(f.label + '最多 ' + f.max + ' 个字')
    if (!b.project.editable.includes(k) && data[k] !== b.project.defaults[k])
      throw Error(f.label + '已锁定')
  }
  return data
}
export function plan(b: Bundle, job: Job): Copy[] {
  if (job.project !== b.project.id) throw Error('项目不匹配')
  let items = [{ ...b.project.defaults, ...job.set }] as Copy[]
  for (const k of keys) {
    const a = job.vary[k]
    if (!a) continue
    if (job.set[k] !== undefined || !b.project.editable.includes(k))
      throw Error('固定项不能同时变化 ' + k)
    if (items.length * a.length > 100) throw Error('当前单批最多 100 条')
    items = items.flatMap((item) => a.map((x) => ({ ...item, [k]: x })))
  }
  return items.map((v) => validateCopy(b, v))
}
