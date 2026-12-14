import {
  modes,
  roles,
  labels,
  signatures,
  beatSpec,
  type Mode,
  type Role,
} from '../src/direction.ts'
import { preset } from '../src/stage.ts'
import { directFrame } from './art.ts'
import type { Film, Source } from '../src/film.ts'

const text = {
  comedy: ['最后一只布丁', '那谁吃的？', '我没吃！', '嘴比话诚实'],
  case: ['消失的布丁', '被忽略的爪印', '嘴角的奶油', '证据正在消失'],
  chapter: ['一只焦糖布丁', '一只空盘子', '一位常客', '一位满意的常客'],
  rush: ['目标，布丁', '盘中失窃', '锁定嫌疑猫', '完美清盘！'],
}
const names = ['pudding', 'clue', 'witness', 'ending']
const filename = (i: number) => 'KinoForm-' + names[i] + '.jpg'
type Art = Record<string, { data: string; hash: string }>
const art = () => document.getElementById('pudding-art')
let bank: Art | undefined
function book(): Art {
  return (bank ??= JSON.parse(art()?.textContent ?? '{}'))
}
export function bundled(s: Source) {
  const i = names.findIndex((_, i) => s.file === filename(i))
  return i >= 0 && book()[names[i]]?.hash === s.fingerprint
}
export function originals() {
  return names.map(
    (name, i) =>
      new File([Uint8Array.from(atob(book()[name].data), (v) => v.charCodeAt(0))], filename(i), {
        type: 'image/jpeg',
      }),
  )
}
export function sampleCopy(m: Film, mode: Mode, initial = false) {
  const old = m.style.direction?.visual
  for (const [i, c] of m.clips.entries()) {
    if (initial) {
      const role = roles[i]
      c.beat = beatSpec.parse({
        role,
        x: role === 'clue' ? 0.873 : role === 'reaction' ? 0.585 : 0.5,
        y: role === 'reaction' ? 0.64 : 0.5,
      })
    }
    const beat = c.beat
    if (!beat || c.locked) continue
    const j = roles.indexOf(beat.role)
    if (c.source !== filename(j) || !m.sources.some((s) => s.file === c.source && bundled(s)))
      continue
    if (initial || (old && beat.text === text[old][j])) beat.text = text[mode][j]
  }
}
export function drawChoices(pick: (mode: Mode) => void) {
  const group = document.getElementById('directions')!
  const ready = names.map(async (k) => {
    if (!book()[k]) return null
    const img = new Image()
    img.src = 'data:image/jpeg;base64,' + book()[k].data
    await img.decode()
    return img
  })
  function cover(canvas: HTMLCanvasElement, mode: Mode, role: Role) {
    const j = roles.indexOf(role)
    void ready[j].then((img) => {
      if (!img) return
      const c = canvas.getContext('2d')!
      const style = preset(mode)
      canvas.width = 1280
      canvas.height = 720
      // Render at the same composition size as the film.
      const beat = beatSpec.parse({ role, text: text[mode][j], x: role === 'clue' ? 0.873 : 0.5 })
      directFrame(c, style, beat, 20, 38, 0, img, img.width, img.height)
    })
  }
  const home = document.getElementById('punch-cover') as HTMLCanvasElement | null
  if (home) cover(home, 'comedy', 'reaction')
  const chosen: Record<Mode, Role> = {
    comedy: 'reaction',
    case: 'clue',
    chapter: 'setup',
    rush: 'payoff',
  }
  for (const mode of modes) {
    const button = document.createElement('button')
    button.dataset.direction = mode
    button.onclick = () => pick(mode)
    button.title = signatures[mode] + ' · ' + preset(mode).direction!.story.intent
    const label = document.createElement('span')
    label.textContent = labels[mode]
    if (art()) {
      const cv = document.createElement('canvas')
      cv.setAttribute('aria-hidden', 'true')
      cover(cv, mode, chosen[mode])
      button.append(cv)
    }
    button.append(label)
    group.append(button)
  }
}
