import type { Film } from './film.ts'

export const joins = ['lens', 'strip', 'print', 'flip', 'spin', 'pan'] as const
export type Join = (typeof joins)[number]
export const cutNames = {
  detective: '推理三连',
  matinee: '剧场三连',
  lens: '镜头穿越',
  strip: '胶片快移',
  print: '相纸落案',
  flip: '机械翻牌',
  spin: '转盘换景',
  pan: '横移换景',
  straight: '硬切',
  snap: '闪切',
  wedge: '斜切',
  shutter: '快门',
}
export const options = [
  'detective',
  'matinee',
  ...joins,
  'straight',
  'snap',
  'shutter',
  'wedge',
] as const
export type Cut = (typeof options)[number]
export type JoinPlan = { kind: Join; start: number; frames: number; x: number; y: number }
export function originalIndex(m: Film, i: number) {
  let j = i
  while (j > 0) {
    const c = m.clips[j],
      last = m.clips[j - 1]
    if (
      !c.beat?.offset ||
      !last.beat ||
      last.source !== c.source ||
      last.out !== c.in ||
      last.beat.offset + last.out - last.in !== c.beat.offset
    )
      break
    j--
  }
  return j
}
export function joinPlan(m: Film, i: number): JoinPlan | undefined {
  const c = m.clips[i],
    d = m.style.direction,
    b = c.beat
  if (!d || !b || !i || !d.motion.amount || m.style.transition) return
  const root = originalIndex(m, i)
  if (!root || m.clips[root].transition !== undefined) return
  const mode = b.cut ?? d.edit.cut
  const pick =
    mode === 'detective'
      ? joins[(root - 1) % 3]
      : mode === 'matinee'
        ? joins[3 + ((root - 1) % 3)]
        : mode
  if (!joins.some((j) => j === pick)) return
  // The outgoing image is a held cut frame. No hidden handles, no changes to source times.
  const len = b.span ?? c.out - c.in
  const frames = Math.min(
    Math.floor(len * 0.55),
    Math.round((b.frames ?? d.edit.frames ?? 16) * d.motion.amount),
  )
  if (frames < 3 || b.offset >= frames) return
  return { kind: pick as Join, start: -b.offset, frames, x: b.x, y: b.y }
}
export function joinSound(m: Film, i: number) {
  const plan = joinPlan(m, i)
  if (plan && m.style.direction?.audio.gain && m.clips[i].beat?.sound !== 'none') return plan
}
