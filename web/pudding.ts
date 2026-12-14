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
const railText = {
  comedy: ['先转一圈', '谁说我开反了？', '这叫倒车入库', '一路都在打招呼'],
  case: ['转盘能让机车调头', '车头怎么没烟囱？', '烟囱在后面', '煤水车在前，机车倒行'],
  chapter: ['先体面地转个身', '假装一切正常', '然后，倒着开', '乘客只管挥手'],
  rush: ['转向就位', '列车进场', '全速倒行', '抵达终点！'],
}
const names = ['pudding', 'clue', 'witness', 'ending'],
  trains = ['turn', 'approach', 'drive', 'wave']
const all = [...names, ...trains]
const file = (name: string) => 'KinoForm-' + name + (trains.includes(name) ? '.mp4' : '.jpg')
type Art = Record<string, { data: string; hash: string; integrity?: string; cover?: string }>
const art = () => document.getElementById('pudding-art')
let bank: Art | undefined
function book(): Art {
  return (bank ??= JSON.parse(art()?.textContent ?? '{}'))
}
export function bundled(s: Source) {
  const name = all.find((n) => file(n) === s.file)
  return !!name && book()[name]?.hash === s.fingerprint
}
export async function originals(rail: boolean | Source[]) {
  const keys =
    typeof rail === 'boolean'
      ? rail
        ? trains
        : names
      : all.filter((n) => rail.some((s) => s.file === file(n) && bundled(s)))
  return Promise.all(
    keys.map(async (name) => {
      const { integrity } = book()[name]
      if (integrity && trains.includes(name)) {
        const reply = await fetch('./rail/' + name + '.mp4', { mode: 'same-origin', integrity })
        if (!reply.ok) throw Error('无法下载样片，请重试或用离线版打开')
        return new File([await reply.blob()], file(name), { type: 'video/mp4' })
      }
      const raw = atob(book()[name].data),
        buf = new Uint8Array(raw.length)
      for (let j = 0; j < buf.length; j++) buf[j] = raw.charCodeAt(j)
      return new File([buf], file(name), {
        type: trains.includes(name) ? 'video/mp4' : 'image/jpeg',
      })
    }),
  )
}
export function railFilm(m: Film) {
  return m.sources.length === 4 && m.sources.every((s) => s.kind === 'video' && bundled(s))
}
export function railStyle(m: Film, mode: Mode) {
  const s = preset(mode, m.style.ratio),
    d = s.direction!
  if (!railFilm(m)) return s
  d.edit.lengths =
    mode === 'case'
      ? { setup: 76, clue: 88, reaction: 76, payoff: 72 }
      : mode === 'chapter'
        ? { setup: 96, clue: 91, reaction: 82, payoff: 91 }
        : { setup: 60, clue: 82, reaction: 62, payoff: 60 }
  s.rhythm = d.story.order.map((r) => d.edit.lengths[r] / 24)
  return s
}
export function sampleCopy(m: Film, mode: Mode, initial = false) {
  const old = m.style.direction?.visual
  const rail = railFilm(m)
  for (const [i, c] of m.clips.entries()) {
    const source = m.sources.find((s) => s.file === c.source)
    if (!source || !bundled(source) || c.locked) continue
    const train = source.kind === 'video',
      copy = train ? railText : text
    if (initial) {
      const role = roles[i]
      const beat = beatSpec.parse({
        role,
        x: role === 'clue' ? 0.873 : role === 'reaction' ? 0.585 : 0.5,
        y: role === 'reaction' ? 0.64 : 0.5,
      })
      if (train) {
        c.gain = 0.54
        beat.x = beat.y = 0.5
        if (role === 'clue') {
          beat.x = 0.62
          beat.y = 0.409
          beat.path = [
            [0, 0.689, 0.426],
            [22, 0.65, 0.415],
            [47, 0.59, 0.385],
            [65, 0.51, 0.342],
            [82, 0.399, 0.294],
            [97, 0.235, 0.255],
          ]
        }
        if (role === 'reaction') {
          beat.x = 0.48
          beat.y = 0.21
          beat.path = [
            [0, 0.568, 0.29],
            [22, 0.518, 0.244],
            [40, 0.467, 0.21],
            [56, 0.409, 0.172],
            [76, 0.29, 0.116],
            [88, 0.18, 0.09],
          ]
        }
      }
      c.beat = beat
    }
    const b = c.beat
    if (!b) continue
    const j = roles.indexOf(b.role)
    if (c.source !== file((train ? trains : names)[j])) continue
    if (initial || (old && b.text === copy[old][j])) b.text = copy[mode][j]
    if (rail && c.in === 0 && !b.span && !c.locked) c.out = source.frames
  }
}
export function drawChoices(pick: (mode: Mode) => void) {
  const group = document.getElementById('directions')!
  const ready = all.map(async (k) => {
    if (!book()[k]) return null
    const img = new Image()
    img.src = 'data:image/jpeg;base64,' + (book()[k].cover ?? book()[k].data)
    await img.decode()
    return img
  })
  function cover(canvas: HTMLCanvasElement, mode: Mode, role: Role) {
    const j = roles.indexOf(role)
    const rail = mode === 'chapter' || mode === 'case'
    void ready[j + (rail ? 4 : 0)].then((img) => {
      if (!img) return
      const c = canvas.getContext('2d')!
      const style = preset(mode)
      canvas.width = 1280
      canvas.height = 720
      // Render at the same composition size as the film.
      const beat = beatSpec.parse({
        role,
        text: (rail ? railText : text)[mode][j],
        x: role === 'clue' ? 0.546 : 0.5,
        y: role === 'clue' ? 0.36 : 0.5,
      })
      directFrame(c, style, beat, 22, 46, 0, img, img.width, img.height)
    })
  }
  const home = document.getElementById('punch-cover') as HTMLCanvasElement | null
  if (home) cover(home, 'case', 'clue')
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
