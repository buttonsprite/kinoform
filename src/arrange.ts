import type { Kit, Look } from './variety.ts'

export const slots = ['title', 'sticker', 'caption', 'fx', 'cut'] as const
export type Slot = (typeof slots)[number]
export const names = {
  title: '花字',
  sticker: '贴纸',
  caption: '字幕',
  fx: '特效',
  cut: '转场',
} as const
export function arrangement(k: Kit, look: Look = {}) {
  const technique = k.techniques.find((t) => t.name === (look.technique ?? k.defaultTechnique))
  if (!technique) throw Error('该项目里没有这组剪法')
  const parts = { ...technique.layers, ...look.layers }
  for (const s of slots) {
    const id = parts[s]
    if (id !== null && (!id.startsWith(s + '.') || !k.assets.some((a) => a.id === id)))
      throw Error('该轨道不可用 ' + id)
  }
  const solo = k.assets.find((a) => a.id === look.solo)
  if (look.solo) {
    if (!solo || look.layers || look.technique) throw Error('请单独指定要试播的元素')
    if (look.alt && !solo.alt) throw Error('此元素没有第二段文字')
    const altMax = solo.id === 'caption.step' ? 3 : solo.id === 'caption.comment' ? 6 : solo.max
    if ([...(look.text ?? '')].length > solo.max || [...(look.alt ?? '')].length > altMax)
      throw Error('元素文字过长或不可改字')
  } else if (look.text || look.alt) throw Error('仅单项试播支持覆盖元素原文')
  return { technique, parts, solo }
}
