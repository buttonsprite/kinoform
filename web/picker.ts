import { direct, type Bundle } from '../src/model.ts'
import { arrangement, names, slots, type Look } from '../src/variety.ts'
import { draw } from './draw.ts'
import { variety } from './variety.ts'

export type PickState = { mix: Look; single?: Look; editing?: boolean }
const node = <T extends keyof HTMLElementTagNameMap>(tag: T, text?: string, css?: string) => {
  const item = document.createElement(tag)
  if (text !== undefined) item.textContent = text
  if (css) item.className = css
  return item
}
function button(label: string, selected: boolean, action: () => void) {
  const b = node('button', label)
  b.setAttribute('aria-pressed', String(selected))
  b.onclick = action
  return b
}
function choice(
  caption: string,
  values: [string, string][],
  current: string,
  onPick: (value: string) => void,
) {
  const wrap = node('label', undefined, 'choice')
  const s = node('select')
  s.setAttribute('aria-label', caption)
  for (const [id, name] of values) s.append(new Option(name, id))
  s.value = current
  s.onchange = () => onPick(s.value)
  wrap.append(node('span', caption), s)
  return wrap
}
export function picker(
  project: Bundle,
  state: PickState,
  refresh: (play?: boolean) => void,
  redraw: (fraction: number) => void,
) {
  const host = document.getElementById('kit')!,
    controls = document.getElementById('single')!
  const inputs = document.getElementById('fields')!
  host.replaceChildren()
  controls.replaceChildren()
  host.hidden = controls.hidden = true
  inputs.hidden = false
  const k = project.style
  const tabs = document.getElementById('tabs')!
  tabs.replaceChildren()
  tabs.append(
    button('文案', !state.single && !state.editing, () => {
      state.single = undefined
      state.editing = false
      refresh()
    }),
  )
  if (k.layout !== 'variety') return
  host.hidden = !state.editing && !state.single
  inputs.hidden = !host.hidden
  const { parts, technique } = arrangement(k, state.mix)
  const single = state.single

  tabs.append(
    button('剪法 ' + k.techniques.length, !single && !!state.editing, () => {
      state.single = undefined
      state.editing = true
      refresh()
    }),
    button('动效 ' + k.assets.length, !!single, () => {
      if (!single) {
        state.single = { solo: parts.title ?? k.assets[0].id }
        refresh()
      }
    }),
  )

  if (!single) {
    const section = node('div', undefined, 'combo')
    const select = choice(
      '剪法',
      k.techniques.map((g) => [g.name, g.name]),
      technique.name,
      (v) => {
        state.mix = { technique: v }
        refresh(true)
      },
    )
    const desc = node('p', technique.action, 'description')
    section.append(select, desc)
    const grid = node('div', undefined, 'layers')
    for (const key of slots) {
      const choices = k.assets.filter((a) => a.type === names[key])
      const item = choice(
        names[key],
        [['', '关闭'], ...choices.map((a) => [a.id, a.name] as [string, string])],
        parts[key] ?? '',
        (v) => {
          state.mix.layers = { ...state.mix.layers, [key]: v || null }
          refresh(true)
        },
      )
      grid.append(item)
    }
    const more = node('details')
    more.append(node('summary', '什么时候用'))
    more.append(node('p', technique.when + ' ' + technique.stop))
    const cites = k.observations.filter((o) => technique.references.includes(o.id))
    for (const obs of cites)
      more.append(node('div', obs.id + '  ·  ' + obs.timecode + '  ' + obs.technique))
    host.append(section, grid, more)
    return
  }
  const current = k.assets.find((a) => a.id === single.solo)!
  const slot = slots.find((s) => current.id.startsWith(s + '.'))!
  const groups = node('div', undefined, 'groups')
  for (const s of slots.filter((s) => k.assets.some((a) => a.type === names[s])))
    groups.append(
      button(names[s], s === slot, () => {
        if (s === slot) return
        state.single = { solo: k.assets.find((a) => a.type === names[s])!.id }
        refresh()
      }),
    )
  host.append(groups)
  const gallery = node('div', undefined, 'gallery')
  for (const a of k.assets.filter((a) => a.type === current.type)) {
    const b = button(a.name, a === current, () => {
      state.single = { solo: a.id }
      refresh(true)
    })
    b.dataset.asset = a.id
    b.title = a.usage
    const thumb = node('canvas')
    thumb.width = 256
    thumb.height = 144
    thumb.setAttribute('aria-hidden', 'true')
    const sample = direct(project, { solo: a.id })
    const time: Record<string, number> = {
      'cut.ink': 0.12,
      'cut.star': 0.048,
      'cut.tabs': 0.2,
      'cut.tear': 0.085,
      'cut.key': 0.12,
      'cut.strip': 0.16,
      'cut.swipe': 0.25,
    }
    const frame = Math.floor(sample.recipe.frames * (time[a.id] ?? 0.65))
    if (a.type === '转场') draw(thumb, sample, project.project.defaults, frame)
    else {
      const h = thumb.getContext('2d')!
      const raw = document.createElement('canvas')
      raw.width = 512
      raw.height = 288
      variety(raw.getContext('2d')!, sample, k, project.project.defaults, frame, true)
      h.fillStyle = (
        { 花字: '#fff6db', 贴纸: '#d1cafe', 字幕: '#baeadf', 特效: '#efefea' } as const
      )[a.type]
      h.fillRect(0, 0, 256, 144)
      const scale = a.type === '贴纸' ? 1.52 : a.type === '字幕' ? 1.32 : 1.38
      h.drawImage(raw, 128 - 128 * scale, 72 - 72 * scale, 256 * scale, 144 * scale)
    }
    b.prepend(thumb)
    gallery.append(b)
  }
  host.append(gallery)
  controls.hidden = false
  inputs.hidden = true
  controls.append(node('h2', current.name), node('p', current.usage, 'description'))
  function textInput(prop: 'text' | 'alt', label: string, original: string, max: number) {
    const wrap = node('label')
    const field = node('input')
    field.type = 'text'
    field.name = prop
    field.value = single?.[prop] ?? original
    field.setAttribute('aria-label', label)
    field.oninput = (e) => {
      if ((e as InputEvent).isComposing) return
      field.value = [...field.value].slice(0, max).join('')
      single![prop] = field.value.trim() || undefined
      const message = document.getElementById('message')!
      message.textContent = ''
      try {
        redraw(prop === 'text' && current.alt ? 0.23 : 0.71)
      } catch (e) {
        message.textContent = (e as Error).message
      }
    }
    field.addEventListener('compositionend', () => field.dispatchEvent(new Event('input')))
    wrap.append(node('span', label, 'row'), field)
    controls.append(wrap)
  }
  const apply = node('button', '套用动效，保留本片文案', 'apply')
  apply.type = 'button'
  apply.onclick = () => {
    state.mix.layers = { ...state.mix.layers, [slot]: current.id }
    state.single = undefined
    state.editing = true
    refresh(true)
  }
  controls.append(apply)
  if (current.max) textInput('text', '文字', current.text, current.max)
  if (current.alt)
    textInput(
      'alt',
      current.id === 'caption.comment'
        ? '署名'
        : current.id === 'caption.step'
          ? '步骤号'
          : '第二句',
      current.alt,
      current.id === 'caption.step' ? 3 : current.id === 'caption.comment' ? 6 : current.max,
    )
}
