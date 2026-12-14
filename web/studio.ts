import type { Release } from '../src/library.ts'
import { picker, type PickState } from './picker.ts'
import { direct, type Copy, validateCopy, jobShape, plan } from '../src/model.ts'
import { mp4 } from './encode.ts'
import { draw } from './draw.ts'
import { variety } from './variety.ts'
import type { Bundle } from '../src/model.ts'
import { arrangement, checkWords, type Look } from '../src/variety.ts'

function el<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T
}
const clock = (s: number) =>
  String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0')
function download(file: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function transparentFrames(b: Bundle) {
  const style = b.style
  if (style.layout !== 'variety' || !b.look?.solo) throw Error('请选择动效')
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  // Keep transparent frame reads on one rendering backend even after repeated PNG exports.
  const c = canvas.getContext('2d', { willReadFrequently: true })!
  return (frame: number) => {
    variety(c, b, style, b.project.defaults, frame, true)
    return canvas.toDataURL().split(',')[1]
  }
}
export function mount(projects: Release[], initial?: { copy: Copy; look?: Look }) {
  const canvas = el<HTMLCanvasElement>('preview'),
    seek = el<HTMLInputElement>('seek')
  const drafts = projects.map((p) => ({ ...p.bundle.project.defaults }))
  if (initial) drafts[0] = initial.copy
  let selected = 0,
    frame = -1,
    playing = false,
    loop = 0,
    busy = false
  const picks: PickState[] = projects.map(() => ({ mix: {} }))
  if (initial?.look) {
    if (initial.look.solo) picks[0].single = initial.look
    else picks[0].mix = initial.look
  }
  const active = () => {
    const p = projects[selected].bundle,
      state = picks[selected]
    return p.style.layout === 'variety' ? direct(p, state.single ?? state.mix) : p
  }
  let chapterStarts: number[] = []
  function storyline() {
    const b = active()
    const { frames, cue } = b.recipe
    const revision = b.recipe.kind === 'revision'
    const section = b.look?.solo
      ? ([
          [0, 0.14, '入场'],
          [0.32, 0.5, '动作'],
          [0.68, 0.9, '收尾'],
        ] as const)
      : revision
        ? ([
            [0, 0.11, '来消息了'],
            [cue.strike / frames, 0.608, '交付文件'],
            [cue.reveal / frames, 0.88, '揭晓'],
          ] as const)
        : ([
            [0, 0.17, '开场'],
            [cue.strike / frames, (cue.reveal - 2) / frames, '转折'],
            [cue.reveal / frames, 0.87, '揭晓'],
          ] as const)
    const strip = el('chapters')
    strip.replaceChildren()
    chapterStarts = []
    for (const [i, [start, preview, label]] of section.entries()) {
      const button = document.createElement('button'),
        chip = document.createElement('canvas')
      chip.width = 480
      chip.height = 270
      chip.setAttribute('aria-hidden', 'true')
      const position = Math.floor(preview * frames)
      chapterStarts.push(Math.round(start * frames))
      draw(chip, b, drafts[selected], position)
      const line = document.createElement('span')
      const num = document.createElement('b')
      num.textContent = '0' + (i + 1)
      line.append(num, label)
      button.append(chip, line)
      button.onclick = () => {
        pause()
        show(position)
      }
      strip.append(button)
    }
  }
  function show(next: number) {
    const b = active(),
      { frames, fps } = b.recipe
    frame = Math.max(0, Math.min(frames - 1, Math.floor(next)))
    draw(canvas, b, drafts[selected], frame)
    const index = chapterStarts.findLastIndex((n) => frame >= n)
    for (const [i, node] of [...el('chapters').children].entries()) {
      const current = String(i === index)
      if (node.getAttribute('aria-current') !== current) node.setAttribute('aria-current', current)
    }
    seek.value = String(frame)
    seek.style.setProperty('--played', (100 * frame) / (frames - 1) + '%')
    const elapsed = frame === frames - 1 ? frames : frame
    const stamp = (n: number) => (b.look?.solo ? (n / fps).toFixed(2) + 's' : clock(n / fps))
    document.querySelector('time')!.innerHTML =
      stamp(elapsed) + ' <span>/ ' + stamp(frames) + '</span>'
  }
  function pause() {
    cancelAnimationFrame(loop)
    playing = false
    el('playIcon').setAttribute('d', 'M7 4L20 12L7 20Z')
    el('play').setAttribute('aria-label', '播放')
  }
  function toggle() {
    if (playing) return pause()
    playing = true
    const { frames, fps } = active().recipe
    el('playIcon').setAttribute('d', 'M6 5H10V19H6ZM14 5H18V19H14Z')
    el('play').setAttribute('aria-label', '暂停')
    const start = performance.now() - ((frame === frames - 1 ? 0 : frame) * 1000) / fps
    function tick(t: number) {
      show(((t - start) * fps) / 1000)
      if (frame >= frames - 1) pause()
      else loop = requestAnimationFrame(tick)
    }
    loop = requestAnimationFrame(tick)
  }
  el('play').onclick = canvas.onclick = toggle
  el('expand').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (canvas.requestFullscreen) await canvas.requestFullscreen()
    else el('message').textContent = '此设备不支持浏览器全屏'
  }
  document.addEventListener('keydown', (e) => {
    if (e.target !== document.body && e.target !== canvas) return
    if (e.code === 'Space') {
      e.preventDefault()
      toggle()
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      pause()
      show(frame + (e.code === 'ArrowLeft' ? -1 : 1))
    }
  })
  el('reset').onclick = () => {
    drafts[selected] = { ...active().project.defaults }
    picks[selected] = { mix: {} }
    select(selected, true)
  }
  seek.oninput = () => {
    pause()
    show(Number(seek.value))
  }
  function select(n: number, refresh = false, play = false) {
    if (busy) return
    const old = projects[selected].bundle
    selected = n
    pause()
    const b = active(),
      { frames, fps, fields } = b.recipe
    for (const [i, btn] of [...el('choices').children].entries())
      btn.setAttribute('aria-pressed', String(i === n))
    document.querySelector('h1')!.textContent =
      projects.length === 1 ? b.project.title : b.recipe.name
    el('spec').textContent = '16∶9  ·  ' + (frames / fps).toFixed(1) + ' 秒  ·  无声'
    seek.max = String(frames - 1)
    el('fields').replaceChildren()
    el('message').textContent = ''
    const caption =
      b.style.layout === 'variety' ? arrangement(b.style, b.look).parts.caption : undefined
    for (const k of b.project.editable) {
      if (k === 'topic' && (caption === null || caption === 'caption.keys')) continue
      const fieldName =
        b.recipe.kind === 'revision'
          ? { topic: '开场对白', guess: '反问', answer: '揭晓' }[k]
          : k === 'topic' && b.style.layout === 'variety'
            ? '字幕内容'
            : fields[k].label
      const label = document.createElement('label'),
        row = document.createElement('span'),
        count = document.createElement('output')
      const input = document.createElement('input')
      row.className = 'row'
      row.textContent = fieldName
      row.append(count)
      input.type = 'text'
      input.value = drafts[n][k]
      input.name = k
      input.autocomplete = 'off'
      input.setAttribute('aria-label', fieldName)
      const update = () => {
        count.value = [...input.value].length + ' / ' + fields[k].max
      }
      update()
      input.oninput = (e) => {
        if ((e as InputEvent).isComposing) return
        input.value = [...input.value].slice(0, fields[k].max).join('')
        drafts[n][k] = input.value
        storyline()
        update()
        pause()
        el('message').textContent = ''
        show(
          b.recipe.kind === 'revision' && k !== 'answer'
            ? Math.floor(b.recipe.cue.strike * (k === 'guess' ? 0.82 : 0.35))
            : k === 'guess'
              ? Math.floor(b.recipe.cue.strike / 2)
              : frames - 1,
        )
      }
      input.addEventListener('compositionend', () => input.dispatchEvent(new Event('input')))
      label.append(row, input)
      el('fields').append(label)
    }
    picker(
      projects[n].bundle,
      picks[n],
      (motion) => select(n, true, motion),
      (fraction) => {
        pause()
        storyline()
        show(fraction * frames)
      },
    )
    storyline()
    if (play) {
      show(0)
      toggle()
    } else if (picks[n].single) show(frames * (b.look?.solo?.startsWith('cut.') ? 0.48 : 0.68))
    else if (b.recipe.kind === 'revision') show(0)
    else show(!refresh && old.recipe.id === b.recipe.id && frame >= 0 ? frame : frames - 1)
  }
  for (const [n, { bundle }] of projects.entries()) {
    const button = document.createElement('button')
    const chip = document.createElement('canvas')
    chip.width = 384
    chip.height = 216
    chip.setAttribute('aria-hidden', 'true')
    draw(chip, bundle, bundle.project.defaults, Math.floor(0.91 * bundle.recipe.frames))
    const label = document.createElement('span')
    label.textContent = bundle.project.title
    if (bundle.recipe.kind === 'revision') button.style.order = '-1'
    button.append(chip, label)
    button.onclick = () => select(n, true)
    el('choices').append(button)
  }
  if (projects.length === 1) document.body.classList.add('isolate')
  select(
    Math.max(
      0,
      projects.findIndex((r) => r.bundle.recipe.kind === 'revision'),
    ),
  )
  function current() {
    checkWords(picks[selected].single)
    if (picks[selected].single) {
      for (const i of document.querySelectorAll<HTMLInputElement>('#single input'))
        if (!i.value.trim()) throw Error('请填写元素文字')
      return active().project.defaults
    }
    const c = { ...drafts[selected] }
    const activeStyle = active().style
    if (activeStyle.layout === 'variety') {
      const cap = arrangement(activeStyle, active().look).parts.caption
      if (!cap || cap === 'caption.keys') c.topic = active().project.defaults.topic
    }
    for (const k of active().project.editable)
      if (!c[k].trim()) throw Error('请填写「' + active().recipe.fields[k].label + '」')
    return validateCopy(active(), c)
  }
  function report(e: unknown) {
    el('message').textContent = e instanceof Error ? e.message : '请检查输入'
  }
  el('save').onclick = () => {
    try {
      const job = {
        project: active().project.id,
        release: projects[selected].release,
        set: current(),
        look: active().look,
      }
      download(
        new Blob([JSON.stringify(job, null, 2)], { type: 'application/json' }),
        job.project + '.json',
      )
    } catch (e) {
      report(e)
    }
  }
  function restore(input: unknown) {
    const job = jobShape.parse(input)
    const index = projects.findIndex((p) => p.bundle.project.id === job.project)
    if (index < 0 || projects[index].release !== job.release)
      throw Error('请打开与该样片版本对应的参数文件')
    const values = plan(projects[index].bundle, job)
    if (values.length !== 1) throw Error('一次只能打开一个版本')
    direct(projects[index].bundle, job.look)
    drafts[index] = values[0]
    picks[index] = job.look?.solo ? { single: job.look, mix: {} } : { mix: job.look ?? {} }
    select(index, true)
  }
  const load = el<HTMLInputElement>('parameter-file')
  el('parameter-open').onclick = () => {
    load.value = ''
    load.click()
  }
  load.onchange = async () => {
    const file = load.files?.[0]
    if (!file) return
    try {
      restore(JSON.parse(await file.text()))
    } catch (e) {
      report(e)
    }
  }
  const capture = async () => {
    if (busy) throw Error('正在导出')
    const text = el('export').querySelector('span')!
    try {
      const copy = current()
      busy = true
      el('message').textContent = ''
      pause()
      document
        .querySelectorAll(
          'aside button,aside input,#kit button,#kit select,#export,#choices button,#parameter-open,#save',
        )
        .forEach((item) => item.setAttribute('disabled', ''))
      const result = await mp4(
        active(),
        copy,
        (p) => (text.textContent = '导出中 ' + Math.round(100 * p) + '%'),
      )
      const { cue, kind } = active().recipe
      return {
        blob: result,
        name: '接个梗.mp4',
        cuts: kind === 'revision' && !active().look?.solo ? [cue.strike, cue.reveal] : [],
      }
    } finally {
      busy = false
      text.textContent = '导出 MP4'
      document
        .querySelectorAll(
          'aside button,aside input,#kit button,#kit select,#export,#choices button,#parameter-open,#save',
        )
        .forEach((item) => item.removeAttribute('disabled'))
    }
  }
  el('export').onclick = async () => {
    try {
      const { blob } = await capture()
      download(blob, (active().look?.solo ?? active().project.id) + '.mp4')
    } catch (e) {
      report(e)
    }
  }
  Object.assign(window, {
    sampleAPI: { ready: Promise.resolve(), stop: pause, busy: () => busy, capture, restore },
  })
}
// Node uses the same browser encoder for unattended local jobs.
export async function exportJob(p: Release, copy: Copy) {
  const b = p.bundle
  download(await mp4(b, validateCopy(b, copy), () => {}), 'result.mp4')
}
