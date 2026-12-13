import { z } from 'zod'

import { slots, names, type Slot } from './arrange.ts'
export { slots, names, arrangement } from './arrange.ts'

const supported = {
  title: 'hit marker swap bubble seal burst typing versus flip',
  sticker: 'hmm cheer idea freeze sleep shock inspect wait click note folder reaction',
  caption: 'line tag step keys comment',
  fx: 'ring pointer rays glint focus tap check reject underline drag callout selection',
  cut: 'tear key ink swipe tabs star strip',
}
const label = z
  .string()
  .trim()
  .min(1)
  .max(140)
  .regex(/^[^\p{Cc}]+$/u)
const cssColor = z.string().regex(/^#[\da-f]{6}$/i)
const effects = Object.entries(supported).flatMap(([slot, kinds]) =>
  kinds.split(' ').map((k) => slot + '.' + k),
)
export const effectId = z.enum(effects)
const effect = effectId
const layer = effect.nullable()
const layers = z.strictObject({
  title: layer,
  sticker: layer,
  caption: layer,
  fx: layer,
  cut: layer,
})
const code = z.string().regex(/^[AB][0-9]{2}$/)
const refs = z.array(code).max(20)
const asset = z.strictObject({
  id: effect,
  name: label,
  type: z.enum(['字幕', '花字', '贴纸', '特效', '转场']),
  text: z.string().max(40),
  alt: z.string().max(40),
  max: z.int().min(0).max(30),
  duration: z.number().min(0.3).max(12),
  usage: label,
  terms: z.string().max(120),
  references: refs,
})
const technique = z.strictObject({
  name: label,
  question: label,
  when: label,
  action: label,
  stop: label,
  references: refs,
  layers,
})
// Optional local character art. No HTML, URLs or JavaScript in imported styles.
const path = z.tuple([
  z
    .string()
    .max(4096)
    .regex(/^[MmLlHhVvCcSsQqTtAaZzEe0-9 ,.\-+]+$/),
  z.union([cssColor, z.literal('none')]),
  z.union([cssColor, z.literal('none')]),
  z.number().min(0).max(50),
])
export const portrait = z.array(path).max(80)
export const varietyFields = {
  layout: z.literal('variety'),
  mint: cssColor,
  lilac: cssColor,
  typography: label,
  rhythm: label,
  voice: label,
  defaultTechnique: label,
  assets: z.array(asset).min(1).max(45),
  techniques: z.array(technique).min(1).max(40),
  observations: z.array(z.strictObject({ id: code, timecode: label, technique: label })).max(120),
  portraits: z
    .partialRecord(
      z.enum(['hmm', 'cheer', 'shock', 'idea', 'freeze', 'sleep', 'inspect']),
      portrait,
    )
    .optional(),
}
export const lookShape = z.strictObject({
  technique: label.optional(),
  layers: layers.partial().optional(),
  solo: effect.optional(),
  text: label.optional(),
  alt: label.optional(),
})
export type Look = z.infer<typeof lookShape>
export type Asset = z.infer<typeof asset>
export type Technique = z.infer<typeof technique>
const kitShape = z.object(varietyFields)
export type Kit = z.infer<typeof kitShape>
export function checkKit(k: Kit) {
  const ids = new Set(k.assets.map((x) => x.id))
  const clues = new Set(k.observations.map((x) => x.id))
  if (
    ids.size !== k.assets.length ||
    clues.size !== k.observations.length ||
    new Set(k.techniques.map((g) => g.name)).size !== k.techniques.length ||
    !k.techniques.some((g) => g.name === k.defaultTechnique)
  )
    return false
  return (
    k.assets.every(
      (a) =>
        a.type === names[a.id.split('.')[0] as Slot] && a.references.every((r) => clues.has(r)),
    ) &&
    k.techniques.every(
      (g) =>
        g.references.every((r) => clues.has(r)) &&
        slots.every((key) => {
          const id = g.layers[key]
          return id === null || (ids.has(id) && id.startsWith(key + '.'))
        }),
    )
  )
}
export function checkWords(look?: Look) {
  if (look?.solo === 'caption.keys' && look.text) {
    const keys = look.text.split(/[+＋]/)
    if (keys.length > 3 || keys.some((key) => !key.trim()))
      throw Error('快捷键最多三个键名，用 + 分隔')
  }
}
